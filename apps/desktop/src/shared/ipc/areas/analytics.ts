/** 数据分析与作品榜单的 IPC 契约与通道白名单。 */
import type {
  AnalyticsContext,
  AnalyticsDateRange,
  AnalyticsDayRequest,
  AnalyticsDayRow,
  AnalyticsDaySum,
  AnalyticsExportRequest,
  AnalyticsItemRef,
  AnalyticsItemView,
  AnalyticsMetric,
  AnalyticsMonthRow,
  AnalyticsPerfRow,
  AnalyticsPerfSummary,
  AnalyticsRangeRequest,
  AnalyticsRefundRow,
  AnalyticsSummaryRow,
  AnalyticsTab,
  Page,
  RankBoard,
  RankCategory,
  RankChartRow,
  RankContext,
  RankHotRow,
  RankNewBoard,
  RankSearchRow
} from '../../dto/analytics'

export interface AnalyticsContract {
  'analytics:context': { request: null; response: AnalyticsContext }
  /** 是否有可跟踪的作品（模组、广告计划或联机大厅商品）。 */
  'analytics:probe': { request: { tab: AnalyticsTab }; response: boolean }
  'analytics:days': { request: AnalyticsDayRequest; response: AnalyticsDayRow[] }
  'analytics:day-sums': {
    request: { tab: AnalyticsTab; range: AnalyticsDateRange }
    response: AnalyticsDaySum[]
  }
  'analytics:top': {
    request: { tab: AnalyticsTab; metric: AnalyticsMetric; date: string }
    response: AnalyticsItemRef[]
  }
  'analytics:pick': {
    request: { tab: AnalyticsTab; keyword: string; start: number }
    response: Page<AnalyticsItemRef>
  }
  'analytics:wishlist': { request: AnalyticsRangeRequest; response: AnalyticsDayRow[] }
  /** 愿望单默认资源：Top10，没有时取作品列表前 10 个。 */
  'analytics:wishlist-defaults': { request: { date: string }; response: AnalyticsItemRef[] }
  /** 进入愿望单后清除红点；失败不提示。 */
  'analytics:wishlist-seen': { request: null; response: null }
  'analytics:summary': {
    request: { range: AnalyticsDateRange }
    response: AnalyticsSummaryRow[]
  }
  'analytics:months': {
    request: { tab: AnalyticsTab; range: AnalyticsDateRange; date: string }
    response: AnalyticsMonthRow[]
  }
  'analytics:refunds': { request: AnalyticsRangeRequest; response: AnalyticsRefundRow[] }
  'analytics:perf-detail': { request: AnalyticsRangeRequest; response: AnalyticsPerfRow[] }
  'analytics:perf-summary': { request: AnalyticsRangeRequest; response: AnalyticsPerfSummary[] }
  'analytics:item': {
    request: { itemId: string; range: AnalyticsDateRange }
    response: AnalyticsItemView
  }
  'analytics:export': { request: AnalyticsExportRequest; response: { path: string } }
  'rank:context': { request: null; response: RankContext }
  'rank:chart': { request: { board: RankBoard; category: RankCategory }; response: RankChartRow[] }
  'rank:hot': { request: { category: RankCategory; start: number }; response: Page<RankHotRow> }
  'rank:search': { request: { start: number }; response: RankSearchRow[] }
  'rank:new': { request: { category: RankCategory; date: string }; response: RankNewBoard }
}

export const ANALYTICS_CHANNELS = [
  'analytics:context',
  'analytics:probe',
  'analytics:days',
  'analytics:day-sums',
  'analytics:top',
  'analytics:pick',
  'analytics:wishlist',
  'analytics:wishlist-defaults',
  'analytics:wishlist-seen',
  'analytics:summary',
  'analytics:months',
  'analytics:refunds',
  'analytics:perf-detail',
  'analytics:perf-summary',
  'analytics:item',
  'analytics:export',
  'rank:context',
  'rank:chart',
  'rank:hot',
  'rank:search',
  'rank:new'
] as const satisfies readonly (keyof AnalyticsContract)[]
