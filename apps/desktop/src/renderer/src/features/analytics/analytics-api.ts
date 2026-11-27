import type {
  AnalyticsDateRange,
  AnalyticsDayRequest,
  AnalyticsExportRequest,
  AnalyticsMetric,
  AnalyticsRangeRequest,
  AnalyticsTab
} from '../../../../shared/dto/analytics'
import { invoke } from '../../ipc/invoke'

/** 数据分析相关的 IPC 调用。 */
export const analyticsApi = {
  context: () => invoke('analytics:context', null),
  probe: (tab: AnalyticsTab) => invoke('analytics:probe', { tab }),
  days: (request: AnalyticsDayRequest) => invoke('analytics:days', request),
  daySums: (tab: AnalyticsTab, range: AnalyticsDateRange) =>
    invoke('analytics:day-sums', { tab, range }),
  top: (tab: AnalyticsTab, metric: AnalyticsMetric, date: string) =>
    invoke('analytics:top', { tab, metric, date }),
  pick: (tab: AnalyticsTab, keyword: string, start: number) =>
    invoke('analytics:pick', { tab, keyword, start }),
  wishlist: (request: AnalyticsRangeRequest) => invoke('analytics:wishlist', request),
  wishlistDefaults: (date: string) => invoke('analytics:wishlist-defaults', { date }),
  wishlistSeen: () => invoke('analytics:wishlist-seen', null),
  summary: (range: AnalyticsDateRange) => invoke('analytics:summary', { range }),
  months: (tab: AnalyticsTab, range: AnalyticsDateRange, date: string) =>
    invoke('analytics:months', { tab, range, date }),
  refunds: (request: AnalyticsRangeRequest) => invoke('analytics:refunds', request),
  perfDetail: (request: AnalyticsRangeRequest) => invoke('analytics:perf-detail', request),
  perfSummary: (request: AnalyticsRangeRequest) => invoke('analytics:perf-summary', request),
  item: (itemId: string, range: AnalyticsDateRange) => invoke('analytics:item', { itemId, range }),
  exportCsv: (request: AnalyticsExportRequest) => invoke('analytics:export', request)
}
