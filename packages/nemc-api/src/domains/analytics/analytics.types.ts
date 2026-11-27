/** 数据分析与作品榜单的语义类型；日期一律为 YYYY-MM-DD 字符串。 */

/** 数据分析的类别：手机版模组、手机版广告计划、手机版联机大厅商品、手机版开发者账号。 */
export type AnalyticsTab = 'pe' | 'adv' | 'lobby' | 'dape'

/** 日明细中的指标；平台字段名见 analytics.mapper.ts。 */
export type AnalyticsMetric =
  | 'buys'
  | 'downloads'
  | 'diamonds'
  | 'points'
  | 'dau'
  | 'refundRate'
  | 'playtime'
  | 'follows'
  | 'shows'
  | 'fans'
  | 'wishlistAdds'
  | 'wishlistRemoves'
  | 'wishlistPurchases'
  | 'wishlistGifts'

export type AnalyticsMetricValues = Readonly<Record<AnalyticsMetric, number>>

export interface AnalyticsDateRange {
  readonly from: string
  readonly to: string
}

/** 一个资源（或开发者账号）一天的数据。refundRate 为小数。 */
export interface AnalyticsDayRow {
  readonly date: string
  readonly itemId: string
  readonly itemName: string
  readonly uploadTime: string
  readonly advStart: string
  readonly advEnd: string
  readonly values: AnalyticsMetricValues
}

/** 每日汇总：所选范围内全部资源的合计。 */
export interface AnalyticsDaySum {
  readonly date: string
  readonly values: AnalyticsMetricValues
}

export interface AnalyticsItemRef {
  readonly id: string
  readonly name: string
}

export interface AnalyticsDayQuery {
  readonly range: AnalyticsDateRange
  readonly itemIds: readonly string[]
}

/** Top10 与月度明细的参照日（网页端为今天减一个月）。 */
export interface AnalyticsTopQuery {
  readonly metric: AnalyticsMetric
  readonly date: string
}

export interface AnalyticsMonthQuery {
  readonly range: AnalyticsDateRange
  readonly date: string
}

export interface AnalyticsMonthRow {
  /** 月份第一天。 */
  readonly month: string
  readonly itemId: string
  readonly itemName: string
  readonly uploadTime: string
  readonly totalDiamonds: number
  readonly sharableFlow: number
  readonly developerShare: number
  readonly downloads: number
  readonly avgDau: number
  readonly avgDayBuys: number
  readonly mau: number
  readonly advStart: string
  readonly advEnd: string
  readonly buys: number
  readonly shows: number
  readonly advCpm: number
  readonly advIncome: number
}

/** 退款分析：一天一个退款原因一行；reasonRate 为小数。 */
export interface AnalyticsRefundRow {
  readonly date: string
  readonly itemId: string
  readonly itemName: string
  readonly uploadTime: string
  readonly refunds: number
  readonly reason: string
  readonly reasonCount: number
  readonly reasonRate: number
}

/** 性能分析的原始行：一天一个卡顿函数一行，另带大数据预测值。 */
export interface AnalyticsPerfRow {
  readonly itemId: string
  readonly itemName: string
  readonly date: string
  readonly fps: number
  readonly avgTime: number
  readonly count: number
  readonly module: string
  readonly funcName: string
  readonly loadTime: number
  readonly forecastFps: number
  readonly memory: number
  readonly own: boolean
}

/** 单组件数据页的指标。 */
export type AnalyticsItemMetric = 'buys' | 'dau' | 'follows' | 'playtime' | 'diamonds'

type ItemMetricValues = Readonly<Record<AnalyticsItemMetric, number | null>>

/** 单组件数据的一天：本模组的值、超越同类作品的比例（小数）与同类作品均值。 */
export interface AnalyticsItemDayRow extends AnalyticsDayRow {
  readonly rating: number | null
  readonly pass: ItemMetricValues
  readonly peer: ItemMetricValues
}

/** 对比项弹窗与有无作品的探测。scene 为真且关键字为空时带 scene=data_analysis。 */
export interface AnalyticsPickQuery {
  readonly keyword: string
  readonly start: number
  readonly span: number
  readonly scene: boolean
}

export interface AnalyticsVisibility {
  readonly dataAnalysis: boolean
  readonly square: boolean
}

/** 作品榜单的分类：模组、地图、材质光影、联机大厅。 */
export type RankCategory = 'mod' | 'map' | 'texture' | 'lobby'

/** 手游免费榜与手游畅销榜。 */
export type RankBoard = 'free' | 'paid'

/** change 为正表示名次下降，为负表示上升。 */
export interface RankChartRow {
  readonly rank: number
  readonly change: number
  readonly name: string
  readonly metric: number
}

export interface RankHotRow {
  readonly rank: number
  /** 小于 0 表示新上榜。 */
  readonly lastRank: number
  readonly iconUrl: string
  readonly name: string
  readonly developer: string
  readonly typeCode: number
  readonly playtime: number | null
  readonly typePlaytime: number
  readonly rating: number | null
  readonly remarks: number
  readonly updatedAt: string | null
  readonly onRankDays: number
}

export type RankTrend = 'up' | 'down' | 'same'

/** hotValue 为平台原值，显示时乘 100。 */
export interface RankSearchRow {
  readonly rank: number
  readonly trend: RankTrend
  readonly rankChange: number
  readonly keyword: string
  readonly lastRank: number
  readonly days: readonly number[]
  readonly hotValue: number
}

export interface RankNewRow {
  readonly iconUrl: string
  readonly name: string
  readonly developer: string
  readonly rating: number | null
  readonly downloads: number
  readonly playtime: number
  readonly labels: readonly string[]
}

/** 新品热门的期数信息，取自首行。 */
export interface RankNewPeriod {
  readonly week: number
  readonly startDate: string
  readonly endDate: string
}

export interface RankNewBoard {
  readonly period: RankNewPeriod | null
  readonly items: readonly RankNewRow[]
}
