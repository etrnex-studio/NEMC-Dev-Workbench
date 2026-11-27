import { isOk, ok, type Result, mapOk } from '@workbench/shared'
import {
  getAdvPlanList,
  getCommonConfig,
  getDay_summary,
  getDayAnalysis,
  getDaySumAnalysis,
  getDayTopN,
  getFansData,
  getGoodsInfo,
  getMonthAnalysis,
  getPEPerformance,
  getRedSpotCnt,
  getRefundDayAnalysis,
  getShowDataAnalysis,
  getTableList,
  readSportRemove
} from '../../endpoints/endpoints.gen'
import { asRecord, readNumber, readString, type Page } from '../../mapping/read'
import type { Transport } from '../../transport/transport'
import {
  tabSegment,
  toDayParams,
  toDayRows,
  toDaySumParams,
  toDaySums,
  toFansParams,
  toFansRows,
  toItemDayParams,
  toItemDayRows,
  toMonthParams,
  toMonthRows,
  toPerfParams,
  toPerfRows,
  toPickPage,
  toPickParams,
  toRefundParams,
  toRefundRows,
  toSummaryParams,
  toTopItems,
  toTopParams,
  toVisibility
} from './analytics.mapper'
import type {
  AnalyticsDateRange,
  AnalyticsDayQuery,
  AnalyticsDayRow,
  AnalyticsDaySum,
  AnalyticsItemDayRow,
  AnalyticsItemRef,
  AnalyticsMonthQuery,
  AnalyticsMonthRow,
  AnalyticsPerfRow,
  AnalyticsPickQuery,
  AnalyticsRefundRow,
  AnalyticsTab,
  AnalyticsTopQuery,
  AnalyticsVisibility
} from './analytics.types'
import { createRankService, type RankService } from './rank.service'

// 广告计划列表不在端点目录中，路径取自网页端的 API 对象（docs/internal/platform/features/data-income.md §2.1）
const WISHLIST_SPOT = 'WISHLIST_ANALYSIS_TAB'

/** 页面顶部说明所在的运营配置与字段。 */
const INTRO = {
  analysis: ['client_common_switch', 'data_analysis_desc'],
  rank: ['square_instruction', 'product_list_desc']
} as const

/** 数据分析（手机版）与作品榜单。 */
export interface AnalyticsService extends RankService {
  visibility(): Promise<Result<AnalyticsVisibility>>
  /** 数据分析或作品榜单顶部的说明（HTML）。 */
  intro(page: keyof typeof INTRO): Promise<Result<string>>
  /** 数据跟踪的日明细，一次取全量；开发者账号读粉丝数。 */
  days(tab: AnalyticsTab, query: AnalyticsDayQuery): Promise<Result<AnalyticsDayRow[]>>
  /** 愿望单：与模组日明细同一接口。 */
  wishlist(query: AnalyticsDayQuery): Promise<Result<AnalyticsDayRow[]>>
  daySums(tab: AnalyticsTab, range: AnalyticsDateRange): Promise<Result<AnalyticsDaySum[]>>
  topItems(tab: AnalyticsTab, query: AnalyticsTopQuery): Promise<Result<AnalyticsItemRef[]>>
  /** 数据汇总的逐日明细，按资源聚合由调用方完成。 */
  summary(range: AnalyticsDateRange): Promise<Result<AnalyticsDayRow[]>>
  months(tab: AnalyticsTab, query: AnalyticsMonthQuery): Promise<Result<AnalyticsMonthRow[]>>
  refunds(query: AnalyticsDayQuery): Promise<Result<AnalyticsRefundRow[]>>
  performance(query: AnalyticsDayQuery): Promise<Result<AnalyticsPerfRow[]>>
  itemDays(itemId: string, range: AnalyticsDateRange): Promise<Result<AnalyticsItemDayRow[]>>
  /** 对比项来源：模组、广告计划或联机大厅商品。 */
  pick(tab: AnalyticsTab, query: AnalyticsPickQuery): Promise<Result<Page<AnalyticsItemRef>>>
  /** 愿望单红点是否亮着。 */
  wishlistSpot(): Promise<Result<boolean>>
  clearWishlistSpot(): Promise<Result<null>>
}

type Query = Readonly<Record<string, string | number | boolean | undefined>>

const PICK_PATHS: Readonly<Record<AnalyticsTab, () => string>> = {
  pe: () => getTableList.path('pe'),
  adv: () => getAdvPlanList.path(),
  lobby: () => getGoodsInfo.path('pe'),
  dape: () => getTableList.path('pe')
}

export function createAnalyticsService(transport: Transport): AnalyticsService {
  const get = async <T>(path: string, query: Query, map: (data: unknown) => T) => {
    const result = await transport.request({ method: 'GET', path, query })
    return mapOk(result, (v) => map(v))
  }
  return {
    ...createRankService(transport),
    visibility: () =>
      get(getShowDataAnalysis.path(), { setting: 'data_analysis_show,square_show' }, toVisibility),
    intro: (page) => {
      const [name, field] = INTRO[page]
      return get(getCommonConfig.path(name), {}, (data) =>
        readString(asRecord(asRecord(data)['setting'])[field])
      )
    },
    days: (tab, { range, itemIds }) =>
      tab === 'dape'
        ? get(getFansData.path('/day_fans_detail/'), toFansParams(range), toFansRows)
        : get(getDayAnalysis.path(tabSegment(tab)), toDayParams(tab, range, itemIds), toDayRows),
    wishlist: ({ range, itemIds }) =>
      get(
        getDayAnalysis.path('/'),
        { ...toDayParams('pe', range, itemIds), is_need_us_rank_data: undefined },
        toDayRows
      ),
    daySums: (tab, range) =>
      get(getDaySumAnalysis.path(tabSegment(tab)), toDaySumParams(tab, range), toDaySums),
    topItems: (tab, { metric, date }) =>
      get(getDayTopN.path(tabSegment(tab)), toTopParams(tab, metric, date), toTopItems),
    summary: (range) => get(getDay_summary.path(), toSummaryParams(range), toDayRows),
    months: (tab, { range, date }) =>
      get(getMonthAnalysis.path(tabSegment(tab)), toMonthParams(tab, range, date), toMonthRows),
    refunds: ({ range, itemIds }) =>
      get(getRefundDayAnalysis.path(), toRefundParams(range, itemIds), toRefundRows),
    performance: ({ range, itemIds }) =>
      get(getPEPerformance.path(), toPerfParams(range, itemIds), toPerfRows),
    itemDays: (itemId, range) =>
      get(getDayAnalysis.path('/'), toItemDayParams(itemId, range), toItemDayRows),
    pick: (tab, query) =>
      get(PICK_PATHS[tab](), toPickParams(tab, query), (data) => toPickPage(tab, data)),
    wishlistSpot: () =>
      get(getRedSpotCnt.path(), {}, (data) => readNumber(asRecord(data)[WISHLIST_SPOT]) === 1),
    clearWishlistSpot: async () => {
      const result = await transport.request({
        method: 'POST',
        path: readSportRemove.path(),
        body: { type: WISHLIST_SPOT }
      })
      return isOk(result) ? ok(null) : result
    }
  }
}
