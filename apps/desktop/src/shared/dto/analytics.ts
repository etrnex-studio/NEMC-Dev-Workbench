/** 数据分析与作品榜单的视图模型；语义类型复用 nemc-api，只做 import type。 */
import type {
  AnalyticsDateRange,
  AnalyticsDayRow,
  AnalyticsDaySum,
  AnalyticsItemMetric,
  AnalyticsItemRef,
  AnalyticsMetric,
  AnalyticsMonthRow,
  AnalyticsPerfRow,
  AnalyticsRefundRow,
  AnalyticsTab,
  Page,
  RankBoard,
  RankCategory,
  RankChartRow,
  RankHotRow,
  RankNewBoard,
  RankSearchRow
} from '@workbench/nemc-api'

export type {
  AnalyticsDateRange,
  AnalyticsDayRow,
  AnalyticsDaySum,
  AnalyticsItemMetric,
  AnalyticsItemRef,
  AnalyticsMetric,
  AnalyticsMonthRow,
  AnalyticsPerfRow,
  AnalyticsRefundRow,
  AnalyticsTab,
  Page,
  RankBoard,
  RankCategory,
  RankChartRow,
  RankHotRow,
  RankNewBoard,
  RankSearchRow
}

export interface AnalyticsContext {
  readonly signedIn: boolean
  readonly demo: boolean
  /** 运营开关 data_analysis_show；为假时网页端不提供数据分析。 */
  readonly visible: boolean
  /** 愿望单红点。 */
  readonly wishlistBadge: boolean
}

export interface AnalyticsRangeRequest {
  readonly range: AnalyticsDateRange
  readonly itemIds: readonly string[]
}

export interface AnalyticsDayRequest extends AnalyticsRangeRequest {
  readonly tab: AnalyticsTab
}

/** 数据汇总：所选日期范围内按资源合计。 */
export interface AnalyticsSummaryRow {
  readonly itemId: string
  readonly itemName: string
  readonly uploadTime: string
  readonly buys: number
  readonly downloads: number
  readonly diamonds: number
  readonly points: number
  readonly dau: number
}

/** 性能分析多模组：按模组聚合，帧率与时长取平均，卡顿次数求和。 */
export interface AnalyticsPerfSummary {
  readonly itemId: string
  readonly itemName: string
  readonly loadTime: number
  readonly forecastFps: number
  readonly avgTime: number
  readonly memory: number
  readonly count: number
}

export interface AnalyticsItemMetricView {
  readonly total: number
  /** 超越同类作品的百分比（已乘 100）；没有数据时为 null。 */
  readonly pass: number | null
  readonly own: readonly (number | null)[]
  readonly peer: readonly (number | null)[]
}

/** 单组件数据：逐日对齐的本模组与同类作品序列、汇总与明细。 */
export interface AnalyticsItemView {
  readonly dates: readonly string[]
  readonly rows: readonly AnalyticsDayRow[]
  readonly rating: number | null
  readonly metrics: Readonly<Record<AnalyticsItemMetric, AnalyticsItemMetricView>>
}

/** 导出：主进程按同样的条件重新取数，生成 CSV 并弹出保存对话框。 */
export type AnalyticsExportRequest =
  | ({ readonly page: 'track' } & AnalyticsDayRequest)
  | ({ readonly page: 'wishlist' | 'refunds' } & AnalyticsRangeRequest)
  | { readonly page: 'summary'; readonly range: AnalyticsDateRange }
  | {
      readonly page: 'months'
      readonly tab: AnalyticsTab
      readonly range: AnalyticsDateRange
      readonly date: string
    }
  | {
      readonly page: 'item'
      readonly itemId: string
      readonly range: AnalyticsDateRange
      readonly diamond: boolean
    }

export interface RankContext {
  /** 手机版资源类型码与名称。 */
  readonly typeNames: Readonly<Record<number, string>>
}
