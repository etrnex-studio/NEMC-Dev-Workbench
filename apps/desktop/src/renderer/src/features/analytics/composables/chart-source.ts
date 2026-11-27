import type { Result } from '@workbench/shared'
import type {
  AnalyticsDateRange,
  AnalyticsDayRow,
  AnalyticsDaySum,
  AnalyticsExportRequest,
  AnalyticsItemRef,
  AnalyticsMetric,
  AnalyticsTab
} from '../../../../../shared/dto/analytics'
import { analyticsApi } from '../analytics-api'
import { formatDate } from '../../../lib/date-format'
import { monthsFromToday } from './dates'
import { TRACK_METRICS } from '../../../../../shared/analytics-rules'
import { WISHLIST_METRICS } from './metrics'

/** 数据跟踪与愿望单共用的图表面板配置。 */
export interface ChartSource {
  /** 记住选择用的键。 */
  readonly scope: string
  /** 对比项弹窗的数据来源。 */
  readonly pickTab: AnalyticsTab
  readonly metrics: readonly AnalyticsMetric[]
  /** 开发者账号没有对比区，直接显示全部数据。 */
  readonly selectable: boolean
  /** 是否提供扇形图与每日汇总。 */
  readonly pie: boolean
  readonly titles: { readonly stats: string; readonly detail: string }
  fetch(range: AnalyticsDateRange, ids: readonly string[]): Promise<Result<AnalyticsDayRow[]>>
  defaults(metric: AnalyticsMetric): Promise<Result<AnalyticsItemRef[]>>
  top?(metric: AnalyticsMetric): Promise<Result<AnalyticsItemRef[]>>
  daily?(range: AnalyticsDateRange): Promise<Result<AnalyticsDaySum[]>>
  probe?(): Promise<Result<boolean>>
  exportRequest(range: AnalyticsDateRange, ids: readonly string[]): AnalyticsExportRequest
}

/** Top10 的参照日：今天减一个月。 */
const topDate = (): string => formatDate(monthsFromToday(-1))

export function trackSource(tab: AnalyticsTab): ChartSource {
  const selectable = tab !== 'dape'
  const top = (metric: AnalyticsMetric) => analyticsApi.top(tab, metric, topDate())
  return {
    scope: `track.${tab}`,
    pickTab: tab,
    metrics: TRACK_METRICS[tab],
    selectable,
    pie: selectable,
    titles: { stats: 'analytics.track.statsTitle', detail: 'analytics.track.detailTitle' },
    fetch: (range, ids) => analyticsApi.days({ tab, range, itemIds: ids }),
    defaults: top,
    top,
    daily: (range) => analyticsApi.daySums(tab, range),
    probe: selectable ? () => analyticsApi.probe(tab) : undefined,
    exportRequest: (range, ids) => ({ page: 'track', tab, range, itemIds: ids })
  }
}

export function wishlistSource(): ChartSource {
  // 网页端的 Top10 按购买数取；平台没有返回时退回资源列表的前 10 个
  const top = () => analyticsApi.wishlistDefaults(topDate())
  return {
    scope: 'wishlist',
    pickTab: 'pe',
    metrics: WISHLIST_METRICS,
    selectable: true,
    pie: false,
    titles: { stats: 'analytics.wishlist.statsTitle', detail: 'analytics.wishlist.detailTitle' },
    fetch: (range, ids) => analyticsApi.wishlist({ range, itemIds: ids }),
    defaults: top,
    top,
    exportRequest: (range, ids) => ({ page: 'wishlist', range, itemIds: ids })
  }
}
