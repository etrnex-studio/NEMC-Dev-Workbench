import { mapOk, type Result } from '@workbench/shared'
import {
  getCategory,
  getCommonConfig,
  getMcConstants,
  getQueueLength,
  getReviewFeedback,
  getSubmissionQuota,
  getTableList,
  getUserInfo,
  postComMatainList
} from '../../endpoints/endpoints.gen'
import { asRecord, readNumber, type Page, type PageQuery } from '../../mapping/read'
import type { Transport } from '../../transport/transport'
import { toConsts, toDetail } from './listing-detail.mapper'
import {
  createListingManageService,
  createListingStatusService,
  type ListingManageService,
  type ListingStatusService
} from './listing-status.service'
import {
  toAccount,
  toFeedback,
  toItemPrice,
  toListParams,
  toMaintainItems,
  toPriceSetting,
  toRowsPage,
  toSubmissionQuotas
} from './listing.mapper'
import type {
  ItemPrice,
  ListingAccount,
  ListingConsts,
  ListingDetail,
  ListingQuery,
  ListingRow,
  MaintainItem,
  PriceSetting,
  ReviewFeedback,
  SubmissionQuotaItem
} from './listing.types'

const CATEGORY = 'pe'

/** 批量加入畅玩计划的候选：已通过或已上架、地图/AddOn/材质、钻石定价、尚未加入（components.md §4.4）。 */
const PLAY_PLAN_FILTER = {
  status: 'accept__online__appoint_online',
  pri_type: '1__2__3',
  price_type: 'diamond',
  pe_is_add_play_plan: 'false'
} as const

/** 手机版组件上架管理：列表、详情与各状态动作（docs/internal/platform/features/components.md）。 */
export interface ListingService extends ListingStatusService, ListingManageService {
  account(): Promise<Result<ListingAccount>>
  list(query: ListingQuery): Promise<Result<Page<ListingRow>>>
  playPlanCandidates(query: PageQuery & { keyword: string }): Promise<Result<Page<ListingRow>>>
  detail(id: string): Promise<Result<ListingDetail>>
  itemPrice(id: string): Promise<Result<ItemPrice>>
  consts(): Promise<Result<ListingConsts>>
  feedback(id: string): Promise<Result<ReviewFeedback>>
  /** 机审队列长度。 */
  queueLength(): Promise<Result<number>>
  /** 当期提审额度（皮肤类 / 非皮肤类已用与上限）。 */
  submissionQuota(): Promise<Result<SubmissionQuotaItem[]>>
  /** 需要维护的作品（维护公告）；平台用 POST 读取。 */
  maintainItems(): Promise<Result<MaintainItem[]>>
  priceSetting(): Promise<Result<PriceSetting>>
}

function map<T>(result: Result<unknown>, to: (data: unknown) => T): Result<T> {
  return mapOk(result, (v) => to(v))
}

function createReads(transport: Transport) {
  const get = (path: string, query?: Record<string, string | number | undefined>) =>
    transport.request({ method: 'GET', path, query })
  return {
    account: async () => map(await get(getUserInfo.path()), toAccount),
    list: async (query: ListingQuery) =>
      map(await get(getTableList.path(CATEGORY), toListParams(query)), toRowsPage),
    playPlanCandidates: async ({ keyword, start, span }: PageQuery & { keyword: string }) =>
      map(
        await get(getTableList.path(CATEGORY), {
          start,
          span,
          fuzzy_key: keyword.trim() || undefined,
          ...PLAY_PLAN_FILTER
        }),
        toRowsPage
      ),
    detail: async (id: string) => map(await get(getCategory.path(CATEGORY, id)), toDetail),
    itemPrice: async (id: string) =>
      map(await get(getCategory.path(CATEGORY, id)), (d) => toItemPrice(asRecord(d))),
    consts: async () => map(await get(getMcConstants.path()), toConsts),
    feedback: async (id: string) =>
      map(await get(getReviewFeedback.path(CATEGORY, id)), toFeedback),
    queueLength: async () =>
      map(await get(getQueueLength.path()), (d) => readNumber(asRecord(d)['queue_length'])),
    submissionQuota: async () =>
      map(await get(getSubmissionQuota.path(), { category: CATEGORY }), toSubmissionQuotas),
    maintainItems: async () =>
      map(
        await transport.request({ method: 'POST', path: postComMatainList.path() }),
        toMaintainItems
      ),
    priceSetting: async () =>
      map(await get(getCommonConfig.path('item_price_setting')), (d) =>
        toPriceSetting(asRecord(asRecord(d)['setting']))
      )
  }
}

/** 审核与删除类动作需要调用方传入一次性审批凭证，由传输层核对后才发出请求。 */
export function createListingService(transport: Transport): ListingService {
  return {
    ...createReads(transport),
    ...createListingStatusService(transport),
    ...createListingManageService(transport)
  }
}
