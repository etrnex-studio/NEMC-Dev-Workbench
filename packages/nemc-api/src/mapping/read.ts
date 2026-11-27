/** mapper 读取平台原始数据用的收窄函数：类型不符时返回默认值，未知字段一律忽略。 */
export type Raw = Readonly<Record<string, unknown>>

export const asRecord = (value: unknown): Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Raw) : {}

export const asArray = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : [])

export function readString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : fallback
}

export function readNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback
}

// 平台布尔字段有 true、1、"1"、"true" 几种写法
export const readFlag = (value: unknown): boolean =>
  value === true || value === 1 || value === '1' || value === 'true'

/** 秒级时间戳转毫秒；缺失时为 null。 */
export function readSeconds(value: unknown): number | null {
  const n = readNumber(value, Number.NaN)
  return Number.isNaN(n) ? null : n * 1000
}

export interface Page<T> {
  readonly items: readonly T[]
  readonly total: number
}

export interface PageQuery {
  /** 偏移量，从 0 开始。 */
  readonly start: number
  readonly span: number
}
