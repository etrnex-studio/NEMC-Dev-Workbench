import { randomUUID } from 'node:crypto'
import { uploadVoucher, type EditorVoucher, type UploadedFile } from '@workbench/nemc-api'
import { fail, isOk, mapOk, ok, type Result } from '@workbench/shared'
import type {
  EditorFileKind,
  EditorUpload,
  PackageCategory,
  ProjectPackageUpload,
  VideoUploadResult
} from '../../../../shared/dto/editor'
import { safeImageUrl } from '../../../infra/image-url'
import type { WebappContext } from '../webapp.context'
import {
  uploadAchievementConfig,
  uploadPackage,
  uploadProjectPackage,
  type PackageDeps,
  type Picked,
  type UploadSpec
} from './editor.package'
import { probeMp4, videoProblem } from './editor.video'
import type { DialogTitle } from '../../../infra/file-dialogs'

const MB = 1024 * 1024
const IMAGE_MAX = 10 * MB
// 凭证只在本次运行中有效，数量有上限，避免无限增长
const MAX_UPLOADS = 80

export interface StoredUpload {
  readonly voucher: EditorVoucher
  readonly size: number
  readonly name: string
  /** 上传后的地址；富文本插图直接引用它。 */
  readonly url: string
}

/** 上传凭证的查询：只看得到当前账号上传的条目，切换账号前的上传按已失效处理。 */
export interface UploadLookup {
  get(id: string): StoredUpload | undefined
  /** 地址是否来自本次运行中的某次上传（富文本插图校验用）。 */
  ownsUrl(url: string): boolean
  /** 本次运行中上传得到这个地址的凭证；原有文件没有凭证。 */
  voucherFor(url: string): EditorVoucher | null
}

/** 上传凭证（含签名）只留在主进程，界面拿到的是不透明的上传 ID 或上传后的地址；每条记下上传时的账号。 */
export interface EditorUploads {
  /** 保存前取当前账号的查询。 */
  current(): Promise<UploadLookup>
  /** 记下其他功能（整合包、联机大厅商品）上传的文件；没有签名时失败。 */
  remember(
    file: UploadedFile,
    meta: { fileType: 'image' | 'video'; name: string }
  ): Promise<Result<null>>
  image(input: {
    bytes: Uint8Array
    fileName: string
    width: number
    height: number
  }): Promise<Result<EditorUpload>>
  file(kind: EditorFileKind, category: PackageCategory): Promise<Result<EditorUpload>>
  /** 界面拖入的文件，校验与对话框选择相同。 */
  fileData(
    input: { kind: EditorFileKind; bytes: Uint8Array; fileName: string } & PackageCategory
  ): Promise<Result<EditorUpload>>
  /** 本地项目打包后作为资源包上传。 */
  projectPackage(
    input: { projectId: string; componentId: string | null } & PackageCategory
  ): Promise<Result<ProjectPackageUpload>>
  video(): Promise<Result<VideoUploadResult>>
  videoData(input: { bytes: Uint8Array; fileName: string }): Promise<Result<VideoUploadResult>>
}

// PNG 与 JPEG 的文件头
function imageType(b: Uint8Array): 'image/png' | 'image/jpeg' | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  return b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : null
}

const IMAGE_SPEC: UploadSpec = { fpType: 'image', secure: false }

/** 缓存的一条上传；owner 为上传时当前账号的平台键。 */
interface Entry extends StoredUpload {
  readonly owner: string | null
}

interface Deps {
  readonly ctx: WebappContext
  readonly store: Map<string, Entry>
}

const ownerOf = async (deps: Deps): Promise<string | null> =>
  (await deps.ctx.deps.identity())?.platformKey ?? null

/** 上传并缓存凭证；uploadVoucher 只生成图片与视频的凭证，资源包沿用同样的 body 写法再换掉类型。 */
async function send(deps: Deps, picked: Picked, spec: UploadSpec): Promise<Result<EditorUpload>> {
  // 账号在发出上传之前记下：之后切换了账号，这条凭证也不会被新账号用上
  const owner = await ownerOf(deps)
  const uploaded = await deps.ctx.gate.write('getFilepick', (client) =>
    client.files.upload(new Blob([picked.bytes], { type: picked.mime }), {
      fileType: spec.fpType.toLowerCase(),
      secure: spec.secure,
      fileName: picked.name
    })
  )
  if (!isOk(uploaded)) return uploaded
  const file = uploaded.value
  const stored = keep(deps, file, {
    fpType: spec.fpType,
    name: picked.name,
    size: picked.bytes.byteLength,
    owner
  })
  if (!isOk(stored)) return stored
  const uploadId = stored.value
  return ok({
    uploadId,
    fileName: picked.name,
    size: picked.bytes.byteLength,
    previewUrl: picked.mime.startsWith('image/') ? safeImageUrl(file.url) : ''
  })
}

/** 缓存凭证；超过上限时丢弃最早的一条。 */
function keep(
  deps: Deps,
  file: UploadedFile,
  meta: { fpType: string; name: string; size?: number; owner: string | null }
): Result<string> {
  if (!file.signature) return fail('unknown', '上传结果缺少签名', { code: 'no_signature' })
  const uploadId = randomUUID()
  if (deps.store.size >= MAX_UPLOADS) deps.store.delete(deps.store.keys().next().value ?? '')
  deps.store.set(uploadId, {
    voucher: { ...uploadVoucher(file, 'image'), fileType: meta.fpType },
    size: file.size || (meta.size ?? 0),
    name: meta.name,
    url: file.url,
    owner: meta.owner
  })
  return ok(uploadId)
}

const sameUrl = (stored: StoredUpload, url: string) =>
  url !== '' && (stored.url === url || safeImageUrl(stored.url) === url)

/** 只含当前账号上传条目的查询。 */
async function lookupFor(deps: Deps): Promise<UploadLookup> {
  const owner = await ownerOf(deps)
  const mine = () => [...deps.store.values()].filter((u) => u.owner === owner)
  return {
    get: (id) => {
      const entry = deps.store.get(id)
      return entry?.owner === owner ? entry : undefined
    },
    ownsUrl: (url) => mine().some((u) => sameUrl(u, url)),
    voucherFor: (url) => mine().find((u) => sameUrl(u, url))?.voucher ?? null
  }
}

async function pickImage(deps: Deps, title: DialogTitle): Promise<Result<Picked>> {
  const picked = await deps.ctx.deps.dialogs.pick({
    title,
    extensions: ['png', 'jpg', 'jpeg'],
    maxBytes: IMAGE_MAX
  })
  if (!isOk(picked)) return picked
  const mime = imageType(picked.value.bytes)
  if (!mime) return fail('invalid', '只支持 png、jpg、jpeg 图片', { code: 'image_type' })
  return ok({ ...picked.value, mime })
}

type Dropped = { bytes: Uint8Array; name: string }

/** 拖入的图片：与对话框选择相同的类型与大小校验。 */
function sendDroppedImage(
  deps: Deps,
  dropped: Dropped
): Promise<Result<EditorUpload>> | Result<never> {
  if (dropped.bytes.byteLength > IMAGE_MAX) {
    return fail('invalid', '图片超过 10 MB', { code: 'file_too_large', params: { limit: '10 MB' } })
  }
  const mime = imageType(dropped.bytes)
  if (!mime) return fail('invalid', '只支持 png、jpg、jpeg 图片', { code: 'image_type' })
  return send(deps, { ...dropped, mime }, IMAGE_SPEC)
}

/** 视频：读取文件头校验编码与比例，通过后上传。 */
async function sendVideo(
  deps: Deps,
  video: { bytes: Uint8Array; name: string }
): Promise<Result<VideoUploadResult>> {
  const info = probeMp4(video.bytes)
  const problem = videoProblem(info)
  if (problem) {
    return ok({ status: 'rejected', problem, width: info?.width ?? 0, height: info?.height ?? 0 })
  }
  const spec = { fpType: 'video', secure: false }
  const sent = await send(deps, { ...video, mime: 'video/mp4' }, spec)
  return mapOk(sent, (upload) => ({ status: 'uploaded', upload }))
}

async function uploadVideo(deps: Deps): Promise<Result<VideoUploadResult>> {
  const picked = await deps.ctx.deps.dialogs.pick({
    title: 'video',
    extensions: ['mp4'],
    maxBytes: 50 * MB
  })
  return isOk(picked) ? sendVideo(deps, picked.value) : picked
}

export function createEditorUploads(ctx: WebappContext): EditorUploads {
  const deps: Deps = { ctx, store: new Map() }
  const packages: PackageDeps = { ctx, send: (picked, spec) => send(deps, picked, spec) }
  return {
    current: () => lookupFor(deps),
    remember: async (file, { fileType, name }) => {
      const stored = keep(deps, file, { fpType: fileType, name, owner: await ownerOf(deps) })
      return mapOk(stored, () => null)
    },
    async image({ bytes, fileName, width, height }) {
      if (bytes.byteLength > IMAGE_MAX)
        return fail('invalid', '图片超过 10 MB', {
          code: 'file_too_large',
          params: { limit: '10 MB' }
        })
      const mime = imageType(bytes)
      const actual = mime ? ctx.deps.imageSize(bytes) : null
      if (!mime || !actual || actual.width !== width || actual.height !== height) {
        return fail('invalid', '图片尺寸不符', { code: 'image_size' })
      }
      return send(deps, { bytes, name: fileName, mime }, IMAGE_SPEC)
    },
    async fileData({ kind, bytes, fileName, ...category }) {
      const dropped = { bytes, name: fileName }
      if (kind === 'package') return uploadPackage(packages, category, dropped)
      if (kind === 'achievement') return uploadAchievementConfig(packages, dropped)
      return sendDroppedImage(deps, dropped)
    },
    async file(kind, category) {
      if (kind === 'package') return uploadPackage(packages, category)
      if (kind === 'achievement') return uploadAchievementConfig(packages)
      const picked = await pickImage(deps, kind === 'proof' ? 'proofImage' : 'illustration')
      return isOk(picked) ? send(deps, picked.value, IMAGE_SPEC) : picked
    },
    projectPackage: (input) => uploadProjectPackage(packages, input),
    video: () => uploadVideo(deps),
    videoData: ({ bytes, fileName }) => sendVideo(deps, { bytes, name: fileName })
  }
}
