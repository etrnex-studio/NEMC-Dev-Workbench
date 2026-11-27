import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fail, ok, type Result, compareVersions } from '@workbench/shared'
import type { DevPackVerifyProgress } from '../../../shared/dto/devpacks'
import type { SavedDefault } from './devpacks.default'
import { parseLaunchArgs } from './devpacks.launch'
import { EXECUTABLE, parseManifest } from './devpacks.manifest'
import { createDevPacksService, type DevPacksDeps } from './devpacks.service'
import { isNewer, newestFirst } from './devpacks.version'

const md5 = (text: string): string => createHash('md5').update(text).digest('hex')

interface VersionSpec {
  /** 相对路径（用 /）→ 内容；默认含可执行文件与两个数据文件。 */
  files?: Record<string, string>
  manifest?: 'ok' | 'none' | 'bom-backslash'
  /** 写好清单之后再删掉的文件。 */
  remove?: string[]
  /** 写好清单之后再改写内容的文件。 */
  corrupt?: string[]
}

async function makeVersion(dir: string, spec: VersionSpec = {}): Promise<string> {
  const files: Record<string, string> = {
    [EXECUTABLE]: 'exe',
    'data/a.txt': 'alpha',
    'data/sub/b.bin': 'beta',
    ...spec.files
  }
  for (const [rel, content] of Object.entries(files)) {
    await mkdir(dirname(join(dir, rel)), { recursive: true })
    await writeFile(join(dir, rel), content)
  }
  const mode = spec.manifest ?? 'ok'
  if (mode !== 'none') {
    const slash = (rel: string) => (mode === 'bom-backslash' ? rel.replaceAll('/', '\\') : rel)
    const table = Object.fromEntries(Object.entries(files).map(([rel, c]) => [slash(rel), md5(c)]))
    const text = JSON.stringify({ dirs: ['data'], md5: table })
    await writeFile(join(dir, 'patch.json'), mode === 'bom-backslash' ? `\uFEFF${text}` : text)
  }
  for (const rel of spec.remove ?? []) await rm(join(dir, rel))
  for (const rel of spec.corrupt ?? []) await writeFile(join(dir, rel), 'changed')
  return dir
}

let root = ''
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'devpacks-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

const gameDir = (): string => join(root, 'MCStudioDownload', 'game', 'MinecraftPE_Netease')

function setup(
  options: {
    mcstudio?: boolean
    /** 在 root/MCStudio 放一个官方工作站程序，并作为安装目录返回。 */
    studio?: boolean
    dirs?: string[]
    saved?: SavedDefault | null
    choose?: Result<string>
    platform?: NodeJS.Platform
    onPublish?: () => void
  } = {}
) {
  const state = {
    devpackDirs: options.dirs ?? [],
    devpackDefault: options.saved ?? null,
    devpackLaunchArgs: '',
    mcdkPath: null,
    storageRoot: null,
    projectStorage: {}
  }
  const launched: { file: string; args: readonly string[]; cwd: string }[] = []
  const progress: DevPackVerifyProgress[] = []
  const opened: string[] = []
  const chooseDir = vi.fn(async () => options.choose ?? ok(join(root, 'chosen')))
  const deps: DevPacksDeps = {
    platform: options.platform ?? 'win32',
    locate: async () =>
      options.mcstudio === false
        ? null
        : {
            downloadPath: join(root, 'MCStudioDownload'),
            source: 'registry',
            installPath: options.studio ? join(root, 'MCStudio') : null
          },
    settings: {
      get: async () => ({ ...state, devpackDirs: [...state.devpackDirs] }),
      update: async (patch) => void Object.assign(state, patch)
    },
    chooseDir,
    openPath: async (path) => void opened.push(path),
    launch: async (file, args, { cwd }) => {
      launched.push({ file, args, cwd })
      return { pid: 1, exited: new Promise(() => {}) }
    },
    publish: (p) => {
      progress.push(p)
      options.onPublish?.()
    },
    logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} }
  }
  return { service: createDevPacksService(deps), state, progress, opened, chooseDir, launched }
}

describe('开发包版本号', () => {
  it('按四段数字比较，非数字名称排在最后', () => {
    expect(compareVersions('3.10.0.467018', '3.9.0.1')).toBe(1)
    expect(compareVersions('3.10', '3.10.0.0')).toBe(0)
    const names = ['custom', '3.9.0.1', '3.10.0.467018', 'beta', '3.10.0.2']
    expect(names.sort(newestFirst)).toEqual([
      '3.10.0.467018',
      '3.10.0.2',
      '3.9.0.1',
      'beta',
      'custom'
    ])
    expect(isNewer('3.10.0.1', 'custom')).toBe(false)
  })
})

describe('开发包清单', () => {
  it('允许 BOM 与反斜杠；越出版本目录的条目不读取；无法解析时为 null', () => {
    const entries = parseManifest(
      '\uFEFF{"md5":{"a\\\\b.txt":"ABC","../x":"1","C:/y":"2","n":3}}',
      root
    )
    expect(entries?.map((e) => [e.key, e.file, e.md5])).toEqual([
      ['a\\b.txt', join(root, 'a', 'b.txt'), 'abc'],
      ['../x', null, '1'],
      ['C:/y', null, '2']
    ])
    expect(parseManifest('{"dirs":[]}', root)).toBeNull()
    expect(parseManifest('not json', root)).toBeNull()
  })
})

describe('开发包扫描', () => {
  it('识别状态、跳过无关目录，新版本在前，默认自动选择最新的完整版本', async () => {
    await makeVersion(join(gameDir(), '3.9.0.1'))
    await makeVersion(join(gameDir(), '3.10.0.467018'), { manifest: 'bom-backslash' })
    await makeVersion(join(gameDir(), '3.11.0.1'), { remove: ['data/a.txt'] })
    await makeVersion(join(gameDir(), '3.12.0.1'), { remove: [EXECUTABLE] })
    await makeVersion(join(gameDir(), 'custom-build'), { manifest: 'none' })
    await mkdir(join(gameDir(), 'logs'))
    const { service } = setup()
    const overview = await service.overview()
    expect(overview.supported).toBe(true)
    expect(overview.sources).toEqual([
      { kind: 'mcstudio', path: gameDir(), detectedBy: 'registry', present: true }
    ])
    expect(overview.versions.map((v) => [v.version, v.status, v.fileCount, v.missing])).toEqual([
      ['3.12.0.1', 'incomplete', 3, 1],
      ['3.11.0.1', 'incomplete', 3, 1],
      ['3.10.0.467018', 'ok', 3, 0],
      ['3.9.0.1', 'ok', 3, 0],
      ['custom-build', 'unknown', null, 0]
    ])
    expect(overview.defaultVersion).toEqual({
      version: '3.10.0.467018',
      path: join(gameDir(), '3.10.0.467018'),
      explicit: false
    })
    expect(overview.versions.filter((v) => v.isDefault).map((v) => v.version)).toEqual([
      '3.10.0.467018'
    ])
    expect(overview.hint).toBeNull()
  })

  it('用户目录可以是版本目录本身或其上级；与官方目录重复的版本只保留一个', async () => {
    await makeVersion(join(gameDir(), '3.10.0.1'))
    const single = await makeVersion(join(root, 'mine', 'my-pack'))
    const missingDir = join(root, 'gone')
    const { service } = setup({ dirs: [single, gameDir(), missingDir] })
    const overview = await service.overview()
    expect(overview.sources.map((s) => [s.kind, s.detectedBy, s.present])).toEqual([
      ['mcstudio', 'registry', true],
      ['custom', 'user', true],
      ['custom', 'user', true],
      ['custom', 'user', false]
    ])
    expect(overview.versions.map((v) => [v.version, v.source])).toEqual([
      ['3.10.0.1', 'mcstudio'],
      ['my-pack', 'custom']
    ])
  })
})

describe('默认版本与提示', () => {
  it('一个版本都没有时提示未安装', async () => {
    const { service } = setup({ mcstudio: false })
    expect(await service.overview()).toMatchObject({
      versions: [],
      defaultVersion: null,
      hint: 'none'
    })
  })

  it('有比设定的默认版本更新的完整版本时提示更新', async () => {
    const old = await makeVersion(join(gameDir(), '3.9.0.1'))
    await makeVersion(join(gameDir(), '3.10.0.1'))
    const { service } = setup({ saved: { version: '3.9.0.1', path: old.toUpperCase() } })
    const overview = await service.overview()
    expect(overview.defaultVersion).toMatchObject({ version: '3.9.0.1', explicit: true })
    expect(overview.hint).toBe('update')
  })

  it('设定的默认版本不存在或不完整时提示需处理', async () => {
    await makeVersion(join(gameDir(), '3.10.0.1'))
    const broken = await makeVersion(join(gameDir(), '3.9.0.1'), { remove: ['data/a.txt'] })
    const gone = setup({ saved: { version: '3.8.0.1', path: join(gameDir(), '3.8.0.1') } })
    const a = await gone.service.overview()
    expect(a.defaultVersion).toMatchObject({ version: '3.10.0.1', explicit: false })
    expect(a.hint).toBe('attention')
    const incomplete = setup({ saved: { version: '3.9.0.1', path: broken } })
    const b = await incomplete.service.overview()
    expect(b.defaultVersion).toMatchObject({ version: '3.9.0.1', explicit: true })
    expect(b.hint).toBe('attention')
  })

  it('没有完整版本可以自动选择时提示需处理', async () => {
    await makeVersion(join(gameDir(), '3.10.0.1'), { remove: [EXECUTABLE] })
    const { service } = setup()
    expect(await service.overview()).toMatchObject({ defaultVersion: null, hint: 'attention' })
  })

  it('设为默认只接受扫描到的路径，null 恢复自动选择', async () => {
    const old = await makeVersion(join(gameDir(), '3.9.0.1'))
    await makeVersion(join(gameDir(), '3.10.0.1'))
    const { service, state } = setup()
    const before = await service.setDefault({ version: '3.9.0.1', path: old })
    expect(before).toMatchObject({ kind: 'invalid', code: 'unknown_path' })
    await service.overview()
    const set = await service.setDefault({ version: 'forged', path: old.toUpperCase() })
    expect(state.devpackDefault).toEqual({ version: '3.9.0.1', path: old })
    expect(set.kind === 'ok' && set.value.hint).toBe('update')
    const reset = await service.setDefault(null)
    expect(state.devpackDefault).toBeNull()
    expect(reset.kind === 'ok' && reset.value.defaultVersion?.explicit).toBe(false)
  })
})

describe('目录管理', () => {
  it('添加目录：去重、取消原样返回、最多 20 个', async () => {
    const chosen = await makeVersion(join(root, 'chosen'))
    const first = setup()
    const added = await first.service.addDir()
    expect(first.state.devpackDirs).toEqual([chosen])
    expect(added.kind === 'ok' && added.value.versions.map((v) => v.version)).toEqual(['chosen'])
    await first.service.addDir()
    expect(first.state.devpackDirs).toEqual([chosen])

    const cancelled = setup({ choose: fail('invalid', '已取消', { code: 'cancelled' }) })
    expect(await cancelled.service.addDir()).toMatchObject({ code: 'cancelled' })

    const full = setup({ dirs: Array.from({ length: 20 }, (_, i) => join(root, `d${i}`)) })
    expect(await full.service.addDir()).toMatchObject({ kind: 'invalid', code: 'too_many_dirs' })
    expect(full.state.devpackDirs).toHaveLength(20)
  })

  it('移除目录：只接受设置中的目录；默认版本随之消失时恢复自动选择', async () => {
    await makeVersion(join(gameDir(), '3.9.0.1'))
    const mine = await makeVersion(join(root, 'mine', '3.10.0.1'))
    const parent = join(root, 'mine')
    const { service, state } = setup({ dirs: [parent], saved: { version: '3.10.0.1', path: mine } })
    expect(await service.removeDir(join(root, 'other'))).toMatchObject({ code: 'unknown_path' })
    const removed = await service.removeDir(`${parent}/`)
    expect(state.devpackDirs).toEqual([])
    expect(state.devpackDefault).toBeNull()
    expect(removed.kind === 'ok' && removed.value.defaultVersion).toMatchObject({
      version: '3.9.0.1',
      explicit: false
    })
  })

  it('打开目录只接受扫描到的路径', async () => {
    const dir = await makeVersion(join(gameDir(), '3.10.0.1'))
    const { service, opened } = setup()
    await service.overview()
    expect(await service.openFolder(join(root, 'elsewhere'))).toMatchObject({
      code: 'unknown_path'
    })
    expect(await service.openFolder(dir)).toEqual(ok(null))
    expect(opened).toEqual([dir])
  })
})

describe('完整性校验', () => {
  it('列出内容不一致与缺失的文件，并推送进度', async () => {
    const dir = await makeVersion(join(gameDir(), '3.10.0.1'), {
      remove: ['data/a.txt'],
      corrupt: ['data/sub/b.bin']
    })
    const { service, progress } = setup()
    expect(await service.verify(dir)).toMatchObject({ code: 'unknown_path' })
    await service.overview()
    const result = await service.verify(dir)
    expect(result).toEqual(
      ok({
        path: dir,
        total: 3,
        mismatched: ['data/sub/b.bin'],
        missing: ['data/a.txt'],
        cancelled: false
      })
    )
    expect(progress[0]).toEqual({ path: dir, done: 0, total: 3 })
    expect(progress.at(-1)).toEqual({ path: dir, done: 3, total: 3 })
  })

  it('全部一致时列表为空；没有清单的版本不能校验', async () => {
    const dir = await makeVersion(join(gameDir(), '3.10.0.1'), { manifest: 'bom-backslash' })
    const bare = await makeVersion(join(gameDir(), '3.9.0.1'), { manifest: 'none' })
    const { service } = setup()
    await service.overview()
    expect(await service.verify(dir)).toMatchObject({
      kind: 'ok',
      value: { mismatched: [], missing: [], cancelled: false }
    })
    expect(await service.verify(bare)).toMatchObject({ kind: 'invalid', code: 'no_manifest' })
  })

  it('可以取消；同一时间只进行一个', async () => {
    const dir = await makeVersion(join(gameDir(), '3.10.0.1'), { corrupt: ['data/a.txt'] })
    let cancel = (): void => {}
    const { service } = setup({ onPublish: () => cancel() })
    await service.overview()
    const running = service.verify(dir)
    expect(await service.verify(dir)).toMatchObject({ kind: 'invalid', code: 'verify_running' })
    await running
    cancel = () => service.cancelVerify()
    expect(await service.verify(dir)).toEqual(
      ok({ path: dir, total: 3, mismatched: [], missing: [], cancelled: true })
    )
  })
})

describe('非 Windows', () => {
  it('不扫描、不改设置，路径操作一律拒绝', async () => {
    const dir = await makeVersion(join(gameDir(), '3.10.0.1'))
    const { service, state, chooseDir } = setup({ platform: 'linux' })
    expect(await service.overview()).toEqual({
      supported: false,
      sources: [],
      versions: [],
      defaultVersion: null,
      hint: null,
      launchArgs: '',
      officialLatest: null,
      downloading: [],
      studioAvailable: false
    })
    expect(await service.openStudio()).toMatchObject({ code: 'windows_only' })
    expect(await service.addDir()).toMatchObject({ kind: 'ok', value: { supported: false } })
    expect(chooseDir).not.toHaveBeenCalled()
    expect(state.devpackDirs).toEqual([])
    expect(await service.verify(dir)).toMatchObject({ code: 'unknown_path' })
    expect(await service.openFolder(dir)).toMatchObject({ code: 'unknown_path' })
  })
})

describe('启动开发包', () => {
  it('拆分额外参数：引号内保留空白，拒绝 dc_ 参数与不成对的引号', () => {
    expect(parseLaunchArgs('  -a "b c"  d=1 ')).toEqual(ok(['-a', 'b c', 'd=1']))
    expect(parseLaunchArgs('')).toEqual(ok([]))
    expect(parseLaunchArgs('dc_uid=1')).toMatchObject({ code: 'bad_args' })
    expect(parseLaunchArgs('"DC_web=x"')).toMatchObject({ code: 'bad_args' })
    expect(parseLaunchArgs('"open')).toMatchObject({ code: 'bad_args' })
    expect(parseLaunchArgs(Array.from({ length: 33 }, () => 'x').join(' '))).toMatchObject({
      code: 'bad_args'
    })
  })

  it('官方最新版本未知时不标记最新；以版本目录为工作目录启动并附加额外参数；不完整与未知路径拒绝', async () => {
    const old = await makeVersion(join(gameDir(), '3.9.0.1'))
    const latest = await makeVersion(join(gameDir(), '3.10.0.2'))
    const broken = await makeVersion(join(gameDir(), '3.11.0.1'), { remove: [EXECUTABLE] })
    const { service, state, launched } = setup()
    const overview = await service.overview()
    expect(overview.officialLatest).toBeNull()
    expect(overview.versions.some((v) => v.isLatest)).toBe(false)
    expect(await service.setLaunchArgs('dc_uid=1')).toMatchObject({ code: 'bad_args' })
    expect(await service.setLaunchArgs(' -x "a b" ')).toMatchObject({ kind: 'ok' })
    expect(state.devpackLaunchArgs).toBe('-x "a b"')
    expect(await service.launch(latest)).toEqual(ok(null))
    expect(launched).toEqual([{ file: join(latest, EXECUTABLE), args: ['-x', 'a b'], cwd: latest }])
    expect(await service.launch(broken)).toMatchObject({ code: 'incomplete' })
    expect(await service.launch(join(root, 'elsewhere'))).toMatchObject({ code: 'unknown_path' })
    const cmd = await service.command(null, ['config=a.cppconfig'])
    const sizes = await service.sizes()
    expect(Object.keys(sizes).sort()).toEqual([broken, latest, old].sort())
    expect(sizes[latest]).toBeGreaterThan(0)
    expect(cmd).toMatchObject({
      kind: 'ok',
      value: { cwd: latest, args: ['config=a.cppconfig', '-x', 'a b'] }
    })
    expect(old).toBeTruthy()
  })
})

describe('更新状态', () => {
  it('current.json 与 patch.json 不同时为更新未完成；gamecache 中的压缩包为正在下载', async () => {
    const done = await makeVersion(join(gameDir(), '3.10.0.2'))
    await writeFile(join(done, 'current.json'), await readFile(join(done, 'patch.json'), 'utf8'))
    const pending = await makeVersion(join(gameDir(), '3.11.0.1'))
    await writeFile(join(pending, 'current.json'), JSON.stringify({ dirs: [], md5: { a: '1' } }))
    await makeVersion(join(gameDir(), '3.9.0.1'))
    const cache = join(root, 'MCStudioDownload', 'gamecache', 'x64_mc')
    await mkdir(cache, { recursive: true })
    await writeFile(join(cache, '3.12.0.5.zip'), '')
    await writeFile(join(cache, 'notes.zip'), '')
    const { service } = setup()
    const overview = await service.overview()
    const updating = overview.versions.filter((v) => v.updating).map((v) => v.version)
    expect(updating).toEqual(['3.11.0.1'])
    expect(overview.downloading).toEqual(['3.12.0.5'])
  })

  it('找到官方工作站时可以打开它；没有时拒绝', async () => {
    const missing = setup()
    expect((await missing.service.overview()).studioAvailable).toBe(false)
    expect(await missing.service.openStudio()).toMatchObject({ code: 'studio_missing' })
    const exe = join(root, 'MCStudio', 'MCStudio.exe')
    await mkdir(dirname(exe), { recursive: true })
    await writeFile(exe, '')
    const { service, launched } = setup({ studio: true })
    expect((await service.overview()).studioAvailable).toBe(true)
    expect(await service.openStudio()).toEqual(ok(null))
    expect(launched).toEqual([{ file: exe, args: [], cwd: dirname(exe) }])
  })
})
