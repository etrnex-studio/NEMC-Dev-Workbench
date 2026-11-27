import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { posix, win32 } from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { LibraryStatus } from '../../../shared/dto/projects'
import type { HostInfo } from '../../infra/executables'

const LIBRARY_NAME = 'NEMC Workbench Library'
const MANIFEST = 'library.json'
/** 资源库的分类目录（docs/architecture/local-storage.md §6.2）。 */
const LAYOUT = ['projects', 'index', 'builds', 'testing', 'cache', 'logs', 'tmp'] as const

type LibraryDir = (typeof LAYOUT)[number]
type LibraryPaths = { readonly root: string } & Readonly<Record<LibraryDir, string>>

export interface LibraryDeps {
  readonly host: HostInfo
  /** 应用可执行文件路径，用来判断安装在哪个盘。 */
  readonly execPath: string
  readonly settings: {
    get(): Promise<{ libraryPath: string | null }>
    update(patch: { libraryPath: string | null }): Promise<unknown>
  }
  readonly chooseDir: () => Promise<Result<string>>
  readonly openPath: (path: string) => Promise<void>
}

export interface LibraryService {
  status(): Promise<LibraryStatus>
  /** 使用建议的位置建立资源库。 */
  confirm(): Promise<Result<LibraryStatus>>
  /** 经系统对话框选择位置建立资源库。 */
  choose(): Promise<Result<LibraryStatus>>
  paths(): Promise<Result<LibraryPaths>>
  open(): Promise<Result<null>>
}

/**
 * 建议位置：Windows 上装在非系统盘时用安装盘根目录，否则用用户目录；其他系统用用户目录
 * （本地存储架构 §6.1）。资源库不放在安装目录里，卸载与更新不会波及。
 */
export function suggestLibraryPath({ platform, env }: HostInfo, execPath: string): string {
  if (platform !== 'win32') return posix.join(env['HOME'] ?? '/tmp', LIBRARY_NAME)
  const drive = /^[a-z]:/i.exec(execPath)?.[0]?.toUpperCase()
  const system = (env['SystemDrive'] ?? 'C:').toUpperCase()
  if (drive && drive !== system) return `${drive}\\${LIBRARY_NAME}`
  return win32.join(env['USERPROFILE'] ?? `${system}\\Users\\Public`, LIBRARY_NAME)
}

const join = (platform: NodeJS.Platform) => (platform === 'win32' ? win32.join : posix.join)

async function readManifest(root: string, platform: NodeJS.Platform): Promise<boolean> {
  const text = await readFile(join(platform)(root, MANIFEST), 'utf8').catch(() => null)
  if (text === null) return false
  try {
    const parsed = JSON.parse(text) as { version?: unknown }
    return parsed.version === 1
  } catch {
    return false
  }
}

/** 建立目录结构与清单；已有内容但不是资源库的目录不接受，避免把资源库混进别的文件夹。 */
async function establish(root: string, platform: NodeJS.Platform): Promise<Result<null>> {
  const entries = await readdir(root).catch(() => null)
  const isLibrary = await readManifest(root, platform)
  if (entries && entries.length > 0 && !isLibrary) {
    return fail('invalid', '所选文件夹不是空的，也不是已有的资源库，请选择空文件夹', {
      code: 'library_not_empty'
    })
  }
  try {
    const at = join(platform)
    for (const dir of LAYOUT) await mkdir(at(root, dir), { recursive: true })
    if (!isLibrary) {
      const manifest = { version: 1, id: randomUUID(), createdAt: Date.now() }
      await writeFile(at(root, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
    }
    return ok(null)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? 'io'
    return fail('invalid', `无法在该位置建立资源库（${code}）`, {
      code: 'library_io',
      params: { reason: code }
    })
  }
}

export function createLibraryService(deps: LibraryDeps): LibraryService {
  const { platform } = deps.host
  const suggested = () => suggestLibraryPath(deps.host, deps.execPath)

  async function status(): Promise<LibraryStatus> {
    const configured = (await deps.settings.get()).libraryPath
    if (!configured) return { configured: false, path: suggested(), exists: false }
    return { configured: true, path: configured, exists: await readManifest(configured, platform) }
  }

  async function use(root: string): Promise<Result<LibraryStatus>> {
    const made = await establish(root, platform)
    if (!isOk(made)) return made
    await deps.settings.update({ libraryPath: root })
    return ok(await status())
  }

  return {
    status,
    confirm: async () => use((await deps.settings.get()).libraryPath ?? suggested()),
    async choose() {
      const chosen = await deps.chooseDir()
      return isOk(chosen) ? use(chosen.value) : chosen
    },
    async paths() {
      const current = await status()
      if (!current.configured) return fail('invalid', '还没有设置资源库', { code: 'library_unset' })
      if (!current.exists) {
        // 资源库目录被移走或删除：按原位置重建结构（项目索引会显示找不到的项目）
        const rebuilt = await establish(current.path, platform)
        if (!isOk(rebuilt)) return rebuilt
      }
      const at = join(platform)
      const dirs = Object.fromEntries(LAYOUT.map((d) => [d, at(current.path, d)])) as Record<
        LibraryDir,
        string
      >
      return ok({ root: current.path, ...dirs })
    },
    async open() {
      const current = await status()
      if (!current.configured) return fail('invalid', '还没有设置资源库', { code: 'library_unset' })
      await deps.openPath(current.path)
      return ok(null)
    }
  }
}
