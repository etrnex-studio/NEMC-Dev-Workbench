import { nativeImage } from 'electron'

/** 用 Chromium 解码图片取得像素尺寸；无法识别的图片返回 null。 */
export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  const image = nativeImage.createFromBuffer(Buffer.from(bytes))
  return image.isEmpty() ? null : image.getSize()
}
