import { mapOk, type Result } from '@workbench/shared'
import {
  applyReviewActivity,
  cancelJoinDiscountActivity,
  getDiscountActivity,
  getDiscountActivityCandidate,
  getDiscountActivityItems,
  getModuleActivity,
  getModuleActivityDetail,
  getReviewActivity,
  gotModuleActivity,
  joinDiscountActivityItem
} from '../../endpoints/endpoints.gen'
import type { Page, PageQuery } from '../../mapping/read'
import type { Transport } from '../../transport/transport'
import {
  toCandidates,
  toDiscountActivity,
  toDiscountJoined,
  toReviewDetail,
  toReviewJoinBody,
  toReviewJoined,
  toReviewPage
} from './activities.mapper'
import type {
  ActivityCandidate,
  DiscountActivity,
  DiscountJoinedItem,
  DiscountJoinInput,
  ReviewActivityDetail,
  ReviewActivitySummary,
  ReviewJoinedItem,
  ReviewJoinInput
} from './activities.types'

export interface ActivitiesService {
  /** 当前折扣特卖；没有进行中的活动时为 null。 */
  currentDiscount(): Promise<Result<DiscountActivity | null>>
  discountCandidates(activityId: string, moduleId: string): Promise<Result<ActivityCandidate[]>>
  discountJoined(moduleId: string): Promise<Result<DiscountJoinedItem[]>>
  /** 报名会改变资源售价，并让资源退出广告计划。 */
  joinDiscount(input: DiscountJoinInput): Promise<Result<null>>
  /** 只有审核中的报名可以撤销。 */
  cancelDiscount(activityId: string, itemId: string): Promise<Result<null>>
  reviewActivities(page: PageQuery): Promise<Result<Page<ReviewActivitySummary>>>
  reviewActivity(activityId: string): Promise<Result<ReviewActivityDetail>>
  reviewCandidates(activityId: string, moduleId: string): Promise<Result<ActivityCandidate[]>>
  reviewJoined(activityId: string, moduleId: string): Promise<Result<ReviewJoinedItem[]>>
  /** 提交后不能撤销。 */
  joinReview(activityId: string, moduleId: string, input: ReviewJoinInput): Promise<Result<null>>
}

const map = <T, U>(result: Result<T>, fn: (value: T) => U): Result<U> => mapOk(result, (v) => fn(v))

export function createActivitiesService(transport: Transport): ActivitiesService {
  const get = (path: string, query?: Record<string, string | number>) =>
    transport.request({ method: 'GET', path, query })
  const post = async (path: string, body: unknown) =>
    map(await transport.request({ method: 'POST', path, body }), () => null)
  return {
    currentDiscount: async () => map(await get(getDiscountActivity.path()), toDiscountActivity),
    discountCandidates: async (activityId, moduleId) =>
      map(
        await get(getDiscountActivityCandidate.path(), {
          activity_id: activityId,
          module_id: moduleId
        }),
        toCandidates
      ),
    discountJoined: async (moduleId) =>
      map(await get(getDiscountActivityItems.path(moduleId)), toDiscountJoined),
    joinDiscount: (input) =>
      post(joinDiscountActivityItem.path(), {
        activity_id: input.activityId,
        module_id: input.moduleId,
        item_id_list: input.itemIds,
        discount: input.discount,
        partition_id: input.partitionId,
        intro: input.intro
      }),
    cancelDiscount: (activityId, itemId) =>
      post(cancelJoinDiscountActivity.path(), { activity_id: activityId, item_id: itemId }),
    reviewActivities: async (page) =>
      map(await get(getReviewActivity.path(), { ...page }), toReviewPage),
    reviewActivity: async (id) => map(await get(getModuleActivityDetail.path(id)), toReviewDetail),
    reviewCandidates: async (id, moduleId) =>
      map(await get(getModuleActivity.path(id, moduleId)), toCandidates),
    reviewJoined: async (id, moduleId) =>
      map(await get(gotModuleActivity.path(id, moduleId)), toReviewJoined),
    joinReview: (id, moduleId, input) =>
      post(applyReviewActivity.path(id, moduleId), toReviewJoinBody(input))
  }
}
