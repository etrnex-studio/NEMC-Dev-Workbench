/** 读取 MP4 的品牌、时长、编码与画面尺寸，用于上传前的格式检查（规则见 components.md §4.7.6）。 */
import type { VideoProblem } from '../../../../shared/dto/editor'

export interface Mp4Info {
  readonly brands: readonly string[]
  readonly seconds: number
  readonly codec: string
  readonly width: number
  readonly height: number
}

interface Box {
  readonly type: string
  /** 内容起点（跳过盒头）。 */
  readonly start: number
  readonly end: number
}

const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl'])

function fourcc(view: DataView, at: number): string {
  let text = ''
  for (let i = 0; i < 4; i += 1) text += String.fromCharCode(view.getUint8(at + i))
  return text
}

function boxes(view: DataView, from: number, to: number): Box[] {
  const list: Box[] = []
  let at = from
  while (at + 8 <= to) {
    let size = view.getUint32(at)
    let header = 8
    if (size === 1 && at + 16 <= to) {
      size = Number(view.getBigUint64(at + 8))
      header = 16
    } else if (size === 0) size = to - at
    if (size < header || at + size > to) break
    list.push({ type: fourcc(view, at + 4), start: at + header, end: at + size })
    at += size
  }
  return list
}

/** 深度优先找第一个指定类型的盒子，只进入容器盒。 */
function find(view: DataView, scope: Box, path: readonly string[]): Box | null {
  const [head, ...rest] = path
  for (const box of boxes(view, scope.start, scope.end)) {
    if (box.type !== head) continue
    if (rest.length === 0) return box
    const inner = CONTAINERS.has(box.type) ? find(view, box, rest) : null
    if (inner) return inner
  }
  return null
}

function duration(view: DataView, mvhd: Box): number {
  const version = view.getUint8(mvhd.start)
  const scale = view.getUint32(mvhd.start + (version === 1 ? 20 : 12))
  const length =
    version === 1 ? Number(view.getBigUint64(mvhd.start + 24)) : view.getUint32(mvhd.start + 16)
  return scale > 0 ? length / scale : 0
}

function videoTrack(
  view: DataView,
  moov: Box
): { codec: string; width: number; height: number } | null {
  for (const trak of boxes(view, moov.start, moov.end).filter((b) => b.type === 'trak')) {
    const hdlr = find(view, trak, ['mdia', 'hdlr'])
    if (!hdlr || fourcc(view, hdlr.start + 8) !== 'vide') continue
    const stsd = find(view, trak, ['mdia', 'minf', 'stbl', 'stsd'])
    // 第一个样本描述：长度与编码在 entry_count 之后，宽高位于描述内偏移 32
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

/** 无法解析时返回 null。 */
export function probeMp4(bytes: Uint8Array): Mp4Info | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const root: Box = { type: 'root', start: 0, end: bytes.byteLength }
  try {
    const ftyp = find(view, root, ['ftyp'])
    const moov = find(view, root, ['moov'])
    const mvhd = moov ? find(view, moov, ['mvhd']) : null
    const track = moov ? videoTrack(view, moov) : null
    if (!ftyp || !moov || !mvhd || !track) return null
    const brands = [fourcc(view, ftyp.start)]
    for (let at = ftyp.start + 8; at + 4 <= ftyp.end; at += 4) brands.push(fourcc(view, at))
    return { brands, seconds: duration(view, mvhd), ...track }
  } catch {
    // 盒子长度越界等损坏文件按无法读取处理
    return null
  }
}

const BRANDS = ['mp42', 'mp41', 'isom', 'avc1']
const MAX_SECONDS = 90
// 网页端以 floor(高/宽*1000) === 562 判定 16:9
const RATIO = 562

/** 按网页端规则检查；通过时返回 null。 */
export function videoProblem(info: Mp4Info | null): VideoProblem | null {
  if (!info) return 'read'
  if (info.codec !== 'avc1' || !info.brands.some((b) => BRANDS.includes(b))) return 'codec'
  if (info.width <= 0 || Math.floor((info.height / info.width) * 1000) !== RATIO) return 'ratio'
  return info.seconds > MAX_SECONDS ? 'duration' : null
}
