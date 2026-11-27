/** 图片的缩放与重新编码（Chromium 解码）：项目封面与背景写入 .mcwb 前缩到上限，读出时再缩成界面用的尺寸。 */
import { nativeImage } from 'electron'

export interface EncodeOptions {
  /** 最长边的上限（像素），超出时等比缩小。 */
  readonly maxSide: number
  readonly format: 'png' | 'jpeg'
}

export interface EncodedImage {
  readonly bytes: Uint8Array
  readonly width: number
  readonly height: number
}

/** 无法识别的图片返回 null。 */
export function encodeImage(bytes: Uint8Array, options: EncodeOptions): EncodedImage | null {
  let image = nativeImage.createFromBuffer(Buffer.from(bytes))
  if (image.isEmpty()) return null
  const { width, height } = image.getSize()
  const scale = Math.min(1, options.maxSide / Math.max(width, height))
  if (scale < 1) {
    image = image.resize({
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)),
      quality: 'best'
    })
  }
  const out = options.format === 'png' ? image.toPNG() : image.toJPEG(85)
  const size = image.getSize()
  return { bytes: new Uint8Array(out), width: size.width, height: size.height }
}
