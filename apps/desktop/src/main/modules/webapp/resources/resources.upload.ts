import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { ResourceUploadedImage, ResourceUploadedVideo } from '../../../../shared/dto/resources'
import { imageMagicMime, probeMp4Dimensions as probeMp4 } from '../../../../shared/media-probe'
import { safeImageUrl } from '../../../infra/image-url'
import type { WebappContext } from '../webapp.context'
import type { EditorUploads } from '../editor/editor.uploads'

export { probeMp4 }

const MB = 1024 * 1024

interface ImageUpload {
  readonly bytes: Uint8Array
  readonly fileName: string
  readonly width: number
  readonly height: number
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
      const type = imageMagicMime(upload.bytes)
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
