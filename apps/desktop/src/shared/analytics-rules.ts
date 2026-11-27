/** 数据分析各页的指标与可选日期范围，与网页端一致（docs/internal/platform/features/data-income.md）；界面与 MCP 工具共用。 */
import type { AnalyticsMetric, AnalyticsTab } from './dto/analytics'

/** 数据跟踪各类别的指标，顺序与网页端一致。 */
export const TRACK_METRICS: Readonly<Record<AnalyticsTab, readonly AnalyticsMetric[]>> = {
  pe: ['buys', 'downloads', 'diamonds', 'points', 'dau', 'refundRate', 'playtime', 'follows'],
  adv: ['shows', 'buys'],
  lobby: ['buys', 'diamonds'],
  dape: ['fans']
}

/** 退款率与组件涨粉没有 Top10。 */
export const hasTop = (metric: AnalyticsMetric): boolean =>
  metric !== 'refundRate' && metric !== 'follows'

/** 退款率、人均游玩时长、组件涨粉没有每日汇总。 */
export const hasDaily = (metric: AnalyticsMetric): boolean =>
  hasTop(metric) && metric !== 'playtime'

/** 日活的起始日期下限更晚（data-income.md §3.2）。 */
export const dailyMinDate = (metric: AnalyticsMetric): string =>
  metric === 'dau' ? '2021-08-04' : '2021-01-01'

const SUMMARY_MIN_DATE = '2021-09-01'

/** 日期范围的限制；pastDays 表示只能选今天前 n 天到昨天。 */
export interface RangeRule {
  readonly maxDays?: number
  readonly maxMonths?: number
  readonly minDate?: string
  readonly pastDays?: number
}

export const RANGE_RULES = {
  track: { maxDays: 180 },
  refunds: { maxDays: 180 },
  summary: { maxDays: 30, minDate: SUMMARY_MIN_DATE },
  months: { maxMonths: 12, minDate: SUMMARY_MIN_DATE },
  performance: { pastDays: 8 },
  item: { pastDays: 15 }
} as const satisfies Record<string, RangeRule>
