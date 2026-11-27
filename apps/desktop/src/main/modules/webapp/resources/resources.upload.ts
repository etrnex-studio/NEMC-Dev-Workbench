import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { ResourceUploadedImage, ResourceUploadedVideo } from '../../../../shared/dto/resources'
import { safeImageUrl } from '../../../infra/image-url'
import type { WebappContext } from '../webapp.context'
import type { EditorUploads } from '../editor/editor.uploads'

const MB = 1024 * 1024

interface ImageUpload {
  readonly bytes: Uint8Array
  readonly fileName: string
  readonly width: number
  readonly height: number
}

// PNG 与 JPEG 的文件头
function imageType(b: Uint8Array): 'image/png' | 'image/jpeg' | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  return b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : null
}

/** mp4 的画面尺寸（视频轨 tkhd 末尾的 16.16 定点宽高）与是否为 H.264（avc1/avc3 样本描述）。 */
export function probeMp4(
  bytes: Uint8Array
): { width: number; height: number; h264: boolean } | null {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let i = buffer.indexOf('tkhd'); i >= 4; i = buffer.indexOf('tkhd', i + 4)) {
    const size = buffer.readUInt32BE(i - 4)
    const end = i - 4 + size
    if (size < 84 || end > buffer.length) continue
    const width = buffer.readUInt32BE(end - 8) / 65_536
    const height = buffer.readUInt32BE(end - 4) / 65_536
    // 音轨的宽高为 0，继续找视频轨
    if (width > 0 && height > 0) {
      const h264 = buffer.includes('avc1') || buffer.includes('avc3')
      return { width, height, h264 }
    }
  }
  return null
}

/** 网页端按 floor(高/宽×1000) === 562 判断 16:9。 */
const isWide = (v: { width: number; height: number }) =>
  Math.floor((v.height / v.width) * 1000) === 562

export interface ResourcesUploadService {
  /** 上传界面裁剪好的固定尺寸图片：校验类型、大小与精确尺寸后上传。 */
  image(upload: ImageUpload): Promise<Result<ResourceUploadedImage>>
  /** 经系统对话框选择 mp4（≤50MB、H.264、16:9）并上传。 */
  video(): Promise<Result<ResourceUploadedVideo>>
  /** 界面生成的 mp4，校验同上。 */
  videoData(video: { bytes: Uint8Array; name: string }): Promise<Result<ResourceUploadedVideo>>
}

async function sendVideo(
  { ctx, uploads }: Deps,
  video: { bytes: Uint8Array; name: string }
): Promise<Result<ResourceUploadedVideo>> {
  const probe = probeMp4(video.bytes)
  if (!probe || !probe.h264)
    return fail('invalid', '视频需为 H.264 编码的 mp4', { code: 'video_codec' })
  if (!isWide(probe)) return fail('invalid', '视频画面需为 16:9', { code: 'video_ratio' })
  const blob = new Blob([video.bytes], { type: 'video/mp4' })
  const result = await ctx.gate.write('getFilepick', (c) =>
    c.files.upload(blob, { fileType: 'video', secure: false, fileName: video.name })
  )
  if (!isOk(result)) return result
  const kept = await uploads.remember(result.value, { fileType: 'video', name: video.name })
  if (!isOk(kept)) return kept
  return ok({ url: result.value.url, fileName: video.name, size: result.value.size })
}

/** 上传结果记入编辑页的上传缓存：保存时主进程按地址换成签名对象（网页端发 {body, file_type, sign}）。 */
interface Deps {
  readonly ctx: WebappContext
  readonly uploads: EditorUploads
}

export function createResourcesUploadService(
  ctx: WebappContext,
  uploads: EditorUploads
): ResourcesUploadService {
  const { imageSize, dialogs } = ctx.deps
  const deps: Deps = { ctx, uploads }
  return {
    async image(upload) {
      if (upload.bytes.byteLength > 10 * MB)
        return fail('invalid', '图片超过 10 MB', {
          code: 'file_too_large',
          params: { limit: '10 MB' }
        })
      const type = imageType(upload.bytes)
      const actual = type ? imageSize(upload.bytes) : null
      if (!actual || actual.width !== upload.width || actual.height !== upload.height)
        return fail('invalid', '图片尺寸不符', { code: 'image_size' })
      const blob = new Blob([upload.bytes], { type: type ?? undefined })
      const result = await ctx.gate.write('getFilepick', (c) =>
        c.files.upload(blob, { fileType: 'image', secure: false, fileName: upload.fileName })
      )
      if (!isOk(result)) return result
      const url = safeImageUrl(result.value.url)
      if (!url) return fail('unknown', '上传返回的图片地址无法预览', { code: 'image_url' })
      const kept = await uploads.remember(result.value, {
        fileType: 'image',
        name: upload.fileName
      })
      if (!isOk(kept)) return kept
      return ok({ url, fileName: upload.fileName, size: result.value.size })
    },
    async video() {
      const picked = await dialogs.pick({
        title: 'video',
        extensions: ['mp4'],
        maxBytes: 50 * MB
      })
      return isOk(picked) ? sendVideo(deps, picked.value) : picked
    },
    videoData: (video) => sendVideo(deps, video)
  }
}
