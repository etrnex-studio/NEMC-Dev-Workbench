/** 属性检查器辅助函数：颜色数组与十六进制转换、尺寸/九宫格解析与标准枚举选项。 */
import type { JsonUiAnchor } from '../../../../../../../shared/dto/studio-editor'

export const ANCHOR_OPTIONS: { label: JsonUiAnchor; value: JsonUiAnchor }[] = [
  { label: 'top_left', value: 'top_left' },
  { label: 'top_middle', value: 'top_middle' },
  { label: 'top_right', value: 'top_right' },
  { label: 'left_middle', value: 'left_middle' },
  { label: 'center', value: 'center' },
  { label: 'right_middle', value: 'right_middle' },
  { label: 'bottom_left', value: 'bottom_left' },
  { label: 'bottom_middle', value: 'bottom_middle' },
  { label: 'bottom_right', value: 'bottom_right' }
]

export const DRAGGABLE_OPTIONS = ['not_draggable', 'horizontal', 'vertical', 'both'].map((v) => ({
  label: v,
  value: v
}))

export const FONT_TYPE_OPTIONS = [
  'default',
  'unicode',
  'smooth',
  'rune',
  'MinecraftTen',
  'MinecraftSeven',
  'MC_TEN',
  'FZLTHJW_1',
  'FZLTZHJW_2',
  'HanYiLiLiangHeiJian',
  'Mojangles',
  'MINECRAFT_CHINESE'
].map((v) => ({ label: v, value: v }))

export const FONT_SIZE_OPTIONS = ['small', 'normal', 'large', 'extra_large'].map((v) => ({
  label: v,
  value: v
}))

export const ALIGN_OPTIONS = ['left', 'center', 'right'].map((v) => ({ label: v, value: v }))
export const ORIENTATION_OPTIONS = ['vertical', 'horizontal'].map((v) => ({ label: v, value: v }))
export const RESCALING_OPTIONS = ['none', 'horizontal', 'vertical'].map((v) => ({
  label: v,
  value: v
}))
export const TILED_OPTIONS = [
  { label: 'false', value: 'false' },
  { label: 'true', value: 'true' },
  { label: 'x', value: 'x' },
  { label: 'y', value: 'y' }
]
export const CLIP_DIR_OPTIONS = ['left', 'right', 'up', 'down'].map((v) => ({ label: v, value: v }))
export const RENDERER_OPTIONS = [
  'gradient_renderer',
  'paper_doll_renderer',
  'live_player_renderer',
  'netease_paper_doll_renderer',
  'inventory_item_renderer',
  'hover_text_renderer'
].map((v) => ({ label: v, value: v }))

export function parseDim(raw: string): number | string {
  const trimmed = raw.trim()
  return /^-?\d+(?:\.\d+)?$/.test(trimmed) ? Number(trimmed) : trimmed
}

export function pairOfProp(
  props: Record<string, unknown> | undefined,
  key: string,
  fallback: readonly [unknown, unknown]
): readonly [unknown, unknown] {
  const raw = props?.[key]
  return Array.isArray(raw) && raw.length >= 2 ? [raw[0], raw[1]] : fallback
}

export function numPairOfProp(
  props: Record<string, unknown> | undefined,
  key: string,
  fallback: readonly [number, number]
): readonly [number, number] {
  const [a, b] = pairOfProp(props, key, fallback)
  const na = Number(a)
  const nb = Number(b)
  return [Number.isFinite(na) ? na : fallback[0], Number.isFinite(nb) ? nb : fallback[1]]
}

function byteHex(unit: unknown, fallback = 1): string {
  const num = Number(unit)
  const clamped = Math.max(
    0,
    Math.min(255, Math.round((Number.isFinite(num) ? num : fallback) * 255))
  )
  return clamped.toString(16).padStart(2, '0').toUpperCase()
}

export function unitRgbToHex(raw: unknown, fallback = '#FFFFFF'): string {
  if (!Array.isArray(raw) || raw.length < 3) return fallback
  return `#${byteHex(raw[0], 1)}${byteHex(raw[1], 1)}${byteHex(raw[2], 1)}`
}

function parseCssRgb(raw: string): readonly [number, number, number, number] | null {
  const m = raw.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)$/i
  )
  if (!m) return null
  const r = Math.max(0, Math.min(255, Number(m[1])))
  const g = Math.max(0, Math.min(255, Number(m[2])))
  const b = Math.max(0, Math.min(255, Number(m[3])))
  const a = m[4] !== undefined ? Math.max(0, Math.min(1, Number(m[4]))) : 1
  if (![r, g, b, a].every(Number.isFinite)) return null
  return [
    Number((r / 255).toFixed(3)),
    Number((g / 255).toFixed(3)),
    Number((b / 255).toFixed(3)),
    Number(a.toFixed(3))
  ]
}

export function hexToUnitRgba(input: string): readonly [number, number, number, number] | null {
  const trimmed = input.trim()
  if (trimmed.toLowerCase().startsWith('rgb')) return parseCssRgb(trimmed)
  const clean = trimmed.replace('#', '')
  const expanded =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean
  if (expanded.length !== 6 && expanded.length !== 8) return null
  const r = parseInt(expanded.slice(0, 2), 16)
  const g = parseInt(expanded.slice(2, 4), 16)
  const b = parseInt(expanded.slice(4, 6), 16)
  const aByte = expanded.length === 8 ? parseInt(expanded.slice(6, 8), 16) : 255
  if (![r, g, b, aByte].every(Number.isFinite)) return null
  return [
    Number((r / 255).toFixed(3)),
    Number((g / 255).toFixed(3)),
    Number((b / 255).toFixed(3)),
    Number((aByte / 255).toFixed(3))
  ]
}

export function hexToUnitRgb(input: string): readonly [number, number, number] | null {
  const rgba = hexToUnitRgba(input)
  return rgba ? [rgba[0], rgba[1], rgba[2]] : null
}

export function unitRgbaToHex(raw: unknown, fallback = '#000000CC'): string {
  if (!Array.isArray(raw) || raw.length < 3) return fallback
  const a = raw.length >= 4 ? byteHex(raw[3], 1) : 'FF'
  return `#${byteHex(raw[0], 0)}${byteHex(raw[1], 0)}${byteHex(raw[2], 0)}${a}`
}

export function formatNineSlice(raw: unknown): string {
  if (typeof raw === 'number') return String(raw)
  if (Array.isArray(raw)) return raw.map(String).join(', ')
  return ''
}

export function parseNineSlice(raw: string): number | number[] | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const parts = trimmed.split(/[\s,]+/).map(Number)
  if (parts.some((n) => !Number.isFinite(n))) return null
  if (parts.length === 1) return parts[0] ?? null
  if (parts.length === 4) return parts
  return null
}

export function parseTiledValue(val: string): boolean | 'x' | 'y' {
  if (val === 'true') return true
  if (val === 'x' || val === 'y') return val
  return false
}
