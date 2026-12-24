import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { EditorConsts, SubTypeConfig, UploadedFile } from '@workbench/nemc-api'
import { fail, ok } from '@workbench/shared'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PackageCategory } from '../../../../shared/dto/editor'
import { fakeGate, signedOut } from '../__fixtures__/gate'
import type { WebappContext } from '../webapp.context'
import { createEditorUploads } from './editor.uploads'

const file: UploadedFile = {
  url: 'https://x.163.com/new.png',
  size: 3,
  md5: 'm',
  mime: 'image/png',
  signature: 's',
  raw: { url: 'https://x.163.com/new.png' }
}

describe('editor.uploads', () => {
  it('上传凭证只给上传时的账号用：切换账号后查不到，切回来仍可用', async () => {
    let platformKey = 'a'.repeat(64)
    const ctx = {
      gate: fakeGate(signedOut()),
      deps: { identity: async () => ({ platformKey, name: '甲' }) }
    } as unknown as WebappContext
    const uploads = createEditorUploads(ctx)
    expect((await uploads.remember(file, { fileType: 'image', name: 'new.png' })).kind).toBe('ok')
    expect((await uploads.current()).voucherFor(file.url)).not.toBeNull()

    platformKey = 'b'.repeat(64)
    const other = await uploads.current()
    expect(other.voucherFor(file.url)).toBeNull()
    expect(other.ownsUrl(file.url)).toBe(false)

    platformKey = 'a'.repeat(64)
    expect((await uploads.current()).ownsUrl(file.url)).toBe(true)
  })
})

const sub = (id: number, patch: Partial<SubTypeConfig> = {}): SubTypeConfig => ({
  id,
  title: `t${id}`,
  vipOnly: false,
  modVersion: false,
  video: null,
  isEffect: false,
  fpType: null,
  fileType: 'zip',
  fileTypes: ['zip'],
  eqSize: [],
  ltSize: null,
  gtSize: null,
  bodyTypes: [],
  lobby: false,
  ...patch
})

const multi = (raw: string): Partial<SubTypeConfig> => ({
  fileType: raw,
  fileTypes: raw.split('|')
})

const SUB_TYPES: EditorConsts['subTypes'] = {
  '1': [sub(11, multi('zip|mcworld')), sub(12, multi('mcworld'))],
  '4': [
    sub(41, {
      ...multi('png'),
      eqSize: [
        { width: 64, height: 64 },
        { width: 128, height: 128 }
      ]
    }),
    sub(42, { ...multi('png'), ltSize: { width: 512, height: 512 } }),
    sub(43, multi('png'))
  ],
  '5': [sub(51, { fpType: false })],
  '6': [sub(61, multi('zip|mcworld'))]
}

interface Harness {
  readonly ctx: WebappContext
  readonly sent: { fileType: string; secure: boolean; fileName: string; mime: string }[]
  readonly pick: ReturnType<typeof vi.fn>
  readonly built: ReturnType<typeof vi.fn>
}

/** 平台只有 mc_consts 与上传两个接口；对话框、图片尺寸与项目打包由参数给出。 */
function harness(
  options: {
    picked?: { name: string; bytes?: Uint8Array }
    size?: { width: number; height: number } | null
    packageFile?: string
  } = {}
): Harness {
  const sent: Harness['sent'] = []
  const client = {
    editor: { consts: async () => ok({ subTypes: SUB_TYPES }) },
    files: {
      upload: async (blob: Blob, o: { fileType: string; secure: boolean; fileName: string }) => {
        sent.push({ ...o, mime: blob.type })
        return ok({ ...file, url: `https://x.163.com/${o.fileName}` })
      }
    }
  }
  const pick = vi.fn(async () =>
    options.picked
      ? ok({ name: options.picked.name, bytes: options.picked.bytes ?? new Uint8Array([1]) })
      : fail('invalid', '取消', { code: 'cancelled' })
  )
  const built = vi.fn(async () =>
    options.packageFile
      ? ok({ file: options.packageFile, fileName: 'world_1.0.0.zip', planId: 'p1' })
      : fail('invalid', '没有项目')
  )
  const ctx = {
    gate: fakeGate(ok({ client: client as never, demo: true })),
    deps: {
      identity: async () => ({ platformKey: 'a'.repeat(64), name: '甲' }),
      dialogs: { pick },
      imageSize: () => (options.size === undefined ? { width: 64, height: 64 } : options.size),
      projectPackage: built
    }
  } as unknown as WebappContext
  return { ctx, sent, pick, built }
}

const category = (priType: number, subType: number, lobbySync = false): PackageCategory => ({
  priType,
  subType,
  lobbySync
})

describe('资源包的格式', () => {
  it('对话框按以 | 分隔的列表过滤，MIME 按扩展名决定；选择的文件同样检查扩展名', async () => {
    const h = harness({ picked: { name: 'Sky.MCWORLD' } })
    const uploads = createEditorUploads(h.ctx)
    expect((await uploads.file('package', category(1, 11))).kind).toBe('ok')
    expect(h.pick).toHaveBeenCalledWith(expect.objectContaining({ extensions: ['zip', 'mcworld'] }))
    expect(h.sent[0]).toMatchObject({
      fileType: 'zip_package',
      secure: true,
      mime: 'application/octet-stream'
    })

    const wrong = harness({ picked: { name: 'sky.zip' } })
    const result = await createEditorUploads(wrong.ctx).file('package', category(1, 12))
    expect(result).toMatchObject({ code: 'file_type', params: { list: 'mcworld' } })
    expect(wrong.sent).toEqual([])
  })

  it('拖入的文件按列表检查，不区分大小写；zip 按 application/zip 上传', async () => {
    const h = harness()
    const uploads = createEditorUploads(h.ctx)
    const drop = (fileName: string, at: PackageCategory) =>
      uploads.fileData({ kind: 'package', bytes: new Uint8Array([1]), fileName, ...at })
    expect((await drop('a.ZIP', category(1, 11))).kind).toBe('ok')
    expect(h.sent[0]?.mime).toBe('application/zip')
    expect(await drop('a.mcpack', category(1, 11))).toMatchObject({
      code: 'file_type',
      params: { list: 'zip、mcworld' }
    })
  })

  it('已同步联机大厅只收 zip；联机大厅找不到次类别时改查地图的次类别', async () => {
    const h = harness()
    const uploads = createEditorUploads(h.ctx)
    const drop = (fileName: string, at: PackageCategory) =>
      uploads.fileData({ kind: 'package', bytes: new Uint8Array([1]), fileName, ...at })
    expect(await drop('a.mcworld', category(1, 11, true))).toMatchObject({
      code: 'file_type',
      params: { list: 'zip' }
    })
    expect((await drop('a.mcworld', category(6, 12))).kind).toBe('ok')
    expect(await drop('a.zip', category(6, 12))).toMatchObject({ code: 'file_type' })
  })

  it('子类别配置不显示资源包时拒绝上传', async () => {
    const h = harness({ picked: { name: 'a.zip' } })
    const result = await createEditorUploads(h.ctx).file('package', category(5, 51))
    expect(result).toMatchObject({ kind: 'invalid', code: 'package_not_used' })
    expect(h.pick).not.toHaveBeenCalled()
  })
})

describe('图片包的宽高限制', () => {
  const drop = (h: Harness, subType: number) =>
    createEditorUploads(h.ctx).fileData({
      kind: 'package',
      bytes: new Uint8Array([1]),
      fileName: 'skin.png',
      ...category(4, subType)
    })

  it('固定尺寸符合其一即可；皮肤走非安全通道并按 image/png 上传', async () => {
    const h = harness({ size: { width: 128, height: 128 } })
    expect((await drop(h, 41)).kind).toBe('ok')
    expect(h.sent[0]).toMatchObject({ secure: false, mime: 'image/png' })
    expect(await drop(harness({ size: { width: 100, height: 100 } }), 41)).toMatchObject({
      code: 'image_fixed_size',
      params: { sizes: '64*64、128*128' }
    })
  })

  it('超出“小于”限制、无法识别的图片被拒绝；没有限制时不读取尺寸', async () => {
    expect(await drop(harness({ size: { width: 600, height: 100 } }), 42)).toMatchObject({
      code: 'image_over_limit',
      params: { width: 512, height: 512 }
    })
    expect(await drop(harness({ size: null }), 42)).toMatchObject({ code: 'bad_image' })
    expect((await drop(harness({ size: null }), 43)).kind).toBe('ok')
  })

  it('富文本拖入图片 (kind: rich) 校验文件头并登记上传地址，供保存时白名单放行', async () => {
    const h = harness()
    const uploads = createEditorUploads(h.ctx)
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])
    const uploaded = await uploads.fileData({
      kind: 'rich',
      priType: null,
      subType: null,
      lobbySync: false,
      bytes: png,
      fileName: 'intro-shot.png'
    })
    expect(uploaded).toMatchObject({
      kind: 'ok',
      value: { fileName: 'intro-shot.png', previewUrl: 'https://x.163.com/intro-shot.png' }
    })
    expect(h.sent[0]).toMatchObject({ fileType: 'image', mime: 'image/png' })
    expect((await uploads.current()).ownsUrl('https://x.163.com/intro-shot.png')).toBe(true)

    const bad = await uploads.fileData({
      kind: 'rich',
      priType: null,
      subType: null,
      lobbySync: false,
      bytes: new Uint8Array([0x52, 0x49, 0x46, 0x46]),
      fileName: 'intro.webp'
    })
    expect(bad).toMatchObject({ code: 'image_type' })
  })
})

describe('项目打包上传', () => {
  let dir = ''
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true })
    dir = ''
  })

  async function built(): Promise<string> {
    dir = await mkdtemp(join(tmpdir(), 'nw-pack-'))
    const path = join(dir, 'world.zip')
    await writeFile(path, new Uint8Array([0x50, 0x4b, 3, 4]))
    return path
  }

  const input = (at: PackageCategory) => ({ projectId: 'p', componentId: null, ...at })

  it('收 zip 时保持 .zip；只收其他压缩包格式时改用第一个', async () => {
    const zip = harness({ packageFile: await built() })
    const kept = await createEditorUploads(zip.ctx).projectPackage(input(category(1, 11)))
    expect(kept).toMatchObject({ kind: 'ok', value: { fileName: 'world_1.0.0.zip', planId: 'p1' } })

    const world = harness({ packageFile: await built() })
    const renamed = await createEditorUploads(world.ctx).projectPackage(input(category(1, 12)))
    expect(renamed).toMatchObject({ value: { fileName: 'world_1.0.0.mcworld' } })
    expect(world.sent[0]?.mime).toBe('application/octet-stream')
  })

  it('格式列表里没有压缩包时说明不能用项目包，不打包', async () => {
    const h = harness({ packageFile: await built() })
    const result = await createEditorUploads(h.ctx).projectPackage(input(category(4, 43)))
    expect(result).toMatchObject({ code: 'project_package_type', params: { list: 'png' } })
    expect(h.built).not.toHaveBeenCalled()
  })
})
