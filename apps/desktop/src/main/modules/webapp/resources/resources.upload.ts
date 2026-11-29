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

const MP4_CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts'])

function fourcc(view: DataView, at: number): string {
  return String.fromCharCode(
    view.getUint8(at),
    view.getUint8(at + 1),
    view.getUint8(at + 2),
    view.getUint8(at + 3)
  )
}

interface Mp4ScanState {
  width: number
  height: number
  h264: boolean
}

interface Mp4Box {
  readonly type: string
  readonly start: number
  readonly end: number
}

function readMp4Box(view: DataView, at: number, limit: number): Mp4Box | null {
  if (at + 8 > limit) return null
  let size = view.getUint32(at)
  let header = 8
  if (size === 1 && at + 16 <= limit) {
    size = Number(view.getBigUint64(at + 8))
    header = 16
  } else if (size === 0) size = limit - at
  if (size < header || at + size > limit) return null
  return { type: fourcc(view, at + 4), start: at + header, end: at + size }
}

function visitMp4Box(view: DataView, box: Mp4Box, state: Mp4ScanState): void {
  const size = box.end - box.start + 8
  if (box.type === 'tkhd' && size >= 84 && state.width === 0) {
    const width = view.getUint32(box.end - 8) / 65_536
    const height = view.getUint32(box.end - 4) / 65_536
    // 音轨的宽高为 0，只采纳首个视频轨
    if (width > 0 && height > 0) {
      state.width = width
      state.height = height
    }
    return
  }
  if (box.type === 'avc1' || box.type === 'avc3') {
    state.h264 = true
    return
  }
  if (box.type === 'stsd' && box.start + 8 <= box.end) {
    scanMp4Boxes(view, [box.start + 8, box.end], state)
  } else if (MP4_CONTAINERS.has(box.type)) {
    scanMp4Boxes(view, [box.start, box.end], state)
  }
}

function scanMp4Boxes(view: DataView, range: readonly [number, number], state: Mp4ScanState): void {
  let at = range[0]
  const to = range[1]
  while (at + 8 <= to) {
    const box = readMp4Box(view, at, to)
    if (!box) break
    visitMp4Box(view, box, state)
    if (state.width > 0 && state.h264) return
    at = box.end
  }
}

/** mp4 的画面尺寸（视频轨 tkhd 末尾的 16.16 定点宽高）与是否为 H.264（avc1/avc3）；按盒头步进跳过 mdat。 */
export function probeMp4(
  bytes: Uint8Array
): { width: number; height: number; h264: boolean } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const state: Mp4ScanState = { width: 0, height: 0, h264: false }
  try {
    scanMp4Boxes(view, [0, bytes.byteLength], state)
  } catch {
    return null
  }
  return state.width > 0 && state.height > 0 ? state : null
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
