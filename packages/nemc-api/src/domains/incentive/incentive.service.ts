import { mapOk, type Result } from '@workbench/shared'
import {
  getIncentAcDetail,
  getIncentiveActivityList,
  getIncentiveFundConfig,
  getIncentiveHistoryList,
  getUserInfo,
  getVaildItems,
  signUpActivity,
  submitActivityItem
} from '../../endpoints/endpoints.gen'
import type { Page, PageQuery } from '../../mapping/read'
import type { Transport } from '../../transport/transport'
import {
  toActivityDetail,
  toActivityPage,
  toHistoryPage,
  toIncentiveAccount,
  toItemChangeBody,
  toValidItemPage,
  toZoneConfig
} from './incentive.mapper'
import type {
  IncentiveAccount,
  IncentiveActivityDetail,
  IncentiveActivitySummary,
  IncentiveHistoryRow,
  IncentiveItemAction,
  IncentiveTag,
  IncentiveValidItem,
  IncentiveValidItemQuery,
  IncentiveZoneConfig
} from './incentive.types'

/** 活跃激励专区：公告与标签配置、活动列表与详情、报名、提交模组、激励历史。 */
export interface IncentiveService {
  zoneConfig(): Promise<Result<IncentiveZoneConfig>>
  account(): Promise<Result<IncentiveAccount>>
  activities(tag: IncentiveTag, page: PageQuery): Promise<Result<Page<IncentiveActivitySummary>>>
  activity(id: string): Promise<Result<IncentiveActivityDetail>>
  signUp(id: string): Promise<Result<null>>
  /** 可参与活动的模组；按 ID 或名称筛选，空串不筛选。 */
  validItems(id: string, query: IncentiveValidItemQuery): Promise<Result<Page<IncentiveValidItem>>>
  submitItems(
    id: string,
    action: IncentiveItemAction,
    itemIds: readonly string[]
  ): Promise<Result<null>>
  /** 激励历史；网页端固定只查手机版（platform=pe）。 */
  history(page: PageQuery): Promise<Result<Page<IncentiveHistoryRow>>>
}

const map = <T, U>(result: Result<T>, fn: (value: T) => U): Result<U> => mapOk(result, (v) => fn(v))

type Query = Record<string, string | number | undefined>

export function createIncentiveService(transport: Transport): IncentiveService {
  const get = (path: string, query?: Query) => transport.request({ method: 'GET', path, query })
  const post = async (path: string, body?: unknown) =>
    map(await transport.request({ method: 'POST', path, body }), () => null)
  return {
    zoneConfig: async () => map(await get(getIncentiveFundConfig.path()), toZoneConfig),
    account: async () => map(await get(getUserInfo.path()), toIncentiveAccount),
    activities: async (tag, page) =>
      map(await get(getIncentiveActivityList.path(), { tag, ...page }), toActivityPage),
    activity: async (id) =>
      map(await get(getIncentAcDetail.path(id)), (d) => toActivityDetail(d, id)),
    signUp: (id) => post(signUpActivity.path(id)),
    validItems: async (id, q) => {
      const query = {
        start: q.start,
        span: q.span,
        item_id: q.itemId.trim() || undefined,
        item_name: q.itemName.trim() || undefined
      }
      return map(await get(getVaildItems.path(id), query), toValidItemPage)
    },
    submitItems: (id, action, itemIds) =>
      post(submitActivityItem.path(id), toItemChangeBody(action, itemIds)),
    history: async (page) =>
      map(await get(getIncentiveHistoryList.path(), { platform: 'pe', ...page }), toHistoryPage)
  }
}
