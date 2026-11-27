import type { AnalyticsMetric } from '../../../../../shared/dto/analytics'

export const WISHLIST_METRICS: readonly AnalyticsMetric[] = [
  'wishlistAdds',
  'wishlistRemoves',
  'wishlistPurchases',
  'wishlistGifts'
]

/** 系列颜色（token 名）：日汇总固定一种，资源按选择顺序取色。 */
export const DAILY_TONE = 'text-2'
const SERIES_TONES = [
  'primary',
  'info',
  'warning',
  'purple',
  'cyan',
  'error',
  'text',
  'primary-pressed',
  'text-3',
  'success'
]

export const toneAt = (index: number): string =>
  SERIES_TONES[index % SERIES_TONES.length] ?? 'primary'

/** 图表数值格式：退款率是小数，保留更多位。 */
export function chartFormat(metric: AnalyticsMetric): (v: number) => string {
  const digits = metric === 'refundRate' ? 4 : 2
  return (v) => v.toLocaleString(undefined, { maximumFractionDigits: digits })
}

export const percentText = (v: number): string => `${(v * 100).toFixed(2)}%`

export interface SelectedItem {
  readonly id: string
  readonly name: string
}

/** 对比列表中的“日汇总”占位 ID。 */
export const DAILY_ID = '__daily__'
