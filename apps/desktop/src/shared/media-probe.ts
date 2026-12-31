/** 纯 Uint8Array/DataView 的图片文件头与 MP4 盒头探测，零 Node 与 Electron 依赖。 */
import type { VideoProblem } from './dto/editor'

export interface ImageDimensions {
  readonly width: number
  readonly height: number
}

export interface Mp4Info {
  readonly brands: readonly string[]
  readonly seconds: number
  readonly codec: string
  readonly width: number
  readonly height: number
}

export interface Mp4Dimensions {
  readonly width: number
  readonly height: number
  readonly h264: boolean
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const

/** 按完整文件魔数识别 PNG / JPEG，避免仅凭扩展名误判。 */
export function imageMagicMime(bytes: Uint8Array): 'image/png' | 'image/jpeg' | null {
  if (bytes.byteLength >= PNG_SIG.length && PNG_SIG.every((v, i) => bytes[i] === v)) {
    return 'image/png'
  }
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  return null
}

const isPngHeader = (b: Uint8Array): boolean =>
  imageMagicMime(b) === 'image/png' &&
  b.byteLength >= 24 &&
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

function readSofDimensions(view: DataView, offset: number, length: number): ImageDimensions | null {
  if (length < 7) return null
  const height = view.getUint16(offset + 3)
  const width = view.getUint16(offset + 5)
  return width > 0 && height > 0 ? { width, height } : null
}

const isJpegHeader = (b: Uint8Array): boolean => b.byteLength >= 4 && b[0] === 0xff && b[1] === 0xd8
const isJpegEnd = (m: number): boolean => m === 0xd9 || m === 0xda

const readJpegLength = (view: DataView, offset: number, limit: number): number =>
  offset + 2 <= limit ? view.getUint16(offset) : 0

function parseJpegSize(bytes: Uint8Array): ImageDimensions | null {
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
export function parseImageHeader(bytes: Uint8Array): ImageDimensions | null {
  if (isPngHeader(bytes)) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const width = view.getUint32(16)
    const height = view.getUint32(20)
    return width > 0 && height > 0 ? { width, height } : null
  }
  return parseJpegSize(bytes)
}

interface Mp4Box {
  readonly type: string
  readonly start: number
  readonly end: number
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

function readBoxes(view: DataView, from: number, to: number): Mp4Box[] {
  const list: Mp4Box[] = []
  let at = from
  while (at + 8 <= to) {
    const box = readMp4Box(view, at, to)
    if (!box) break
    list.push(box)
    at = box.end
  }
  return list
}

function findBox(view: DataView, scope: Mp4Box, path: readonly string[]): Mp4Box | null {
  const [head, ...rest] = path
  for (const box of readBoxes(view, scope.start, scope.end)) {
    if (box.type !== head) continue
    if (rest.length === 0) return box
    const inner = MP4_CONTAINERS.has(box.type) ? findBox(view, box, rest) : null
    if (inner) return inner
  }
  return null
}

function readDuration(view: DataView, mvhd: Mp4Box): number {
  const version = view.getUint8(mvhd.start)
  const scale = view.getUint32(mvhd.start + (version === 1 ? 20 : 12))
  const length =
    version === 1 ? Number(view.getBigUint64(mvhd.start + 24)) : view.getUint32(mvhd.start + 16)
  return scale > 0 ? length / scale : 0
}

function readVideoTrack(
  view: DataView,
  moov: Mp4Box
): { codec: string; width: number; height: number } | null {
  for (const trak of readBoxes(view, moov.start, moov.end).filter((b) => b.type === 'trak')) {
    const hdlr = findBox(view, trak, ['mdia', 'hdlr'])
    if (!hdlr || fourcc(view, hdlr.start + 8) !== 'vide') continue
    const stsd = findBox(view, trak, ['mdia', 'minf', 'stbl', 'stsd'])
    const entry = stsd ? stsd.start + 8 : -1
    if (!stsd || entry + 36 > stsd.end) return null
    return {
      codec: fourcc(view, entry + 4),
      width: view.getUint16(entry + 32),
      height: view.getUint16(entry + 34)
    }
  }
  return null
}

/** 读取 MP4 的品牌、时长、编码与画面尺寸；按盒头步进跳过 mdat，无法解析返回 null。 */
export function probeMp4(bytes: Uint8Array): Mp4Info | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const root: Mp4Box = { type: 'root', start: 0, end: bytes.byteLength }
  try {
    const ftyp = findBox(view, root, ['ftyp'])
    const moov = findBox(view, root, ['moov'])
    const mvhd = moov ? findBox(view, moov, ['mvhd']) : null
    const track = moov ? readVideoTrack(view, moov) : null
    if (!ftyp || !moov || !mvhd || !track) return null
    const brands = [fourcc(view, ftyp.start)]
    for (let at = ftyp.start + 8; at + 4 <= ftyp.end; at += 4) brands.push(fourcc(view, at))
    return { brands, seconds: readDuration(view, mvhd), ...track }
  } catch {
    // 盒子长度越界等损坏文件按无法读取处理
    return null
  }
}

const BRANDS = ['mp42', 'mp41', 'isom', 'avc1']
const MAX_SECONDS = 90
// 网页端以 floor(高/宽*1000) === 562 判断 16:9
const RATIO = 562

/** 按网页端规则检查视频；通过时返回 null。 */
export function videoProblem(info: Mp4Info | null): VideoProblem | null {
  if (!info) return 'read'
  if (info.codec !== 'avc1' || !info.brands.some((b) => BRANDS.includes(b))) return 'codec'
  if (info.width <= 0 || Math.floor((info.height / info.width) * 1000) !== RATIO) return 'ratio'
  return info.seconds > MAX_SECONDS ? 'duration' : null
}

interface Mp4ScanState {
  width: number
  height: number
  h264: boolean
}

function visitMp4DimBox(view: DataView, box: Mp4Box, state: Mp4ScanState): void {
  const size = box.end - box.start + 8
  if (box.type === 'tkhd' && size >= 84 && state.width === 0) {
    const width = view.getUint32(box.end - 8) / 65_536
    const height = view.getUint32(box.end - 4) / 65_536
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
    scanMp4DimBoxes(view, [box.start + 8, box.end], state)
  } else if (MP4_CONTAINERS.has(box.type)) {
    scanMp4DimBoxes(view, [box.start, box.end], state)
  }
}

function scanMp4DimBoxes(
  view: DataView,
  range: readonly [number, number],
  state: Mp4ScanState
): void {
  let at = range[0]
  const to = range[1]
  while (at + 8 <= to) {
    const box = readMp4Box(view, at, to)
    if (!box) break
    visitMp4DimBox(view, box, state)
    if (state.width > 0 && state.h264) return
    at = box.end
  }
}

/** 探测 MP4 视频轨 tkhd 宽高与 H.264 编码；按盒头步进跳过 mdat。 */
export function probeMp4Dimensions(bytes: Uint8Array): Mp4Dimensions | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const state: Mp4ScanState = { width: 0, height: 0, h264: false }
  try {
    scanMp4DimBoxes(view, [0, bytes.byteLength], state)
  } catch {
    return null
  }
  return state.width > 0 && state.height > 0 ? state : null
}
