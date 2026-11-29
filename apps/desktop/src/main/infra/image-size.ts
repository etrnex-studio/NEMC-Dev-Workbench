import { nativeImage } from 'electron'

interface Dimensions {
  readonly width: number
  readonly height: number
}

const isPng = (b: Uint8Array): boolean =>
  b.byteLength >= 24 &&
  b[0] === 0x89 &&
  b[1] === 0x50 &&
  b[2] === 0x4e &&
  b[3] === 0x47 &&
  b[12] === 0x49 &&
  b[13] === 0x48 &&
  b[14] === 0x44 &&
  b[15] === 0x52

const isSofMarker = (m: number): boolean =>
  (m >= 0xc0 && m <= 0xc3) ||
  (m >= 0xc5 && m <= 0xc7) ||
  (m >= 0xc9 && m <= 0xcb) ||
  (m >= 0xcd && m <= 0xcf)

const isStandaloneMarker = (m: number): boolean => m === 0x01 || (m >= 0xd0 && m <= 0xd7)

/** 读取下一个 JPEG 标记及其后起始偏移；遇无效前缀返回 null。 */
function readJpegMarker(
  bytes: Uint8Array,
  offset: number
): { marker: number; next: number } | null {
  if (bytes[offset] !== 0xff) return null
  let pos = offset
  while (pos < bytes.byteLength && bytes[pos] === 0xff) pos += 1
  if (pos >= bytes.byteLength) return null
  return { marker: bytes[pos] as number, next: pos + 1 }
}

/** 从 SOF 段正文读取宽高；段长不足或尺寸无效时返回 null。 */
function readSofDimensions(view: DataView, offset: number, length: number): Dimensions | null {
  if (length < 7) return null
  const height = view.getUint16(offset + 3)
  const width = view.getUint16(offset + 5)
  return width > 0 && height > 0 ? { width, height } : null
}

const isJpegHeader = (b: Uint8Array): boolean => b.byteLength >= 4 && b[0] === 0xff && b[1] === 0xd8
const isJpegEnd = (m: number): boolean => m === 0xd9 || m === 0xda

const readJpegLength = (view: DataView, offset: number, limit: number): number =>
  offset + 2 <= limit ? view.getUint16(offset) : 0

/** 仅解析 JPEG SOF 帧头获取尺寸；遇到无效段或截断返回 null。 */
function parseJpegSize(bytes: Uint8Array): Dimensions | null {
  if (!isJpegHeader(bytes)) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 2
  while (offset + 4 <= bytes.byteLength) {
    const step = readJpegMarker(bytes, offset)
    if (!step || isJpegEnd(step.marker)) return null
    offset = step.next
    if (isStandaloneMarker(step.marker)) continue
    const length = readJpegLength(view, offset, bytes.byteLength)
    if (length < 2 || offset + length > bytes.byteLength) return null
    if (isSofMarker(step.marker)) return readSofDimensions(view, offset, length)
    offset += length
  }
  return null
}

/** 从 PNG IHDR 或 JPEG SOF 文件头直接读取像素尺寸，无需解码整图；未识别时返回 null。 */
export function parseImageHeader(bytes: Uint8Array): Dimensions | null {
  if (isPng(bytes)) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const width = view.getUint32(16)
    const height = view.getUint32(20)
    return width > 0 && height > 0 ? { width, height } : null
  }
  return parseJpegSize(bytes)
}

/** 优先按文件头直接读取尺寸（微秒级无像素分配），其他格式再回退到 Chromium 解码。 */
export function imageSize(bytes: Uint8Array): Dimensions | null {
  const fast = parseImageHeader(bytes)
  if (fast) return fast
  const image = nativeImage.createFromBuffer(
    Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  )
  return image.isEmpty() ? null : image.getSize()
}
