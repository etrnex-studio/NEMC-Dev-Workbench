import { nativeImage } from 'electron'
import { parseImageHeader, type ImageDimensions } from '../../shared/media-probe'

export { parseImageHeader }

/** 优先按文件头直接读取尺寸（微秒级无像素分配），其他格式再回退到 Chromium 解码。 */
export function imageSize(bytes: Uint8Array): ImageDimensions | null {
  const fast = parseImageHeader(bytes)
  if (fast) return fast
  const image = nativeImage.createFromBuffer(
    Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  )
  return image.isEmpty() ? null : image.getSize()
}
