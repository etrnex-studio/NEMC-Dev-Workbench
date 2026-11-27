import { mapOk, type Result } from '@workbench/shared'
import {
  getApplyContent,
  getCommonConfig,
  getCouponActivity,
  getCouponDetail,
  getPromotionCoupon,
  getPromotionCouponRecord,
  joinCouponActivity,
  postUseCoupon
} from '../../endpoints/endpoints.gen'
import { asRecord, type Page, type PageQuery } from '../../mapping/read'
import type { Transport } from '../../transport/transport'
import {
  toCandidates,
  toCouponActivities,
  toCouponEffect,
  toCouponPage,
  toCouponTexts,
  toUseBody,
  toUsagePage
} from './coupons.mapper'
import type {
  CouponActivity,
  CouponCandidate,
  CouponEffect,
  CouponTexts,
  CouponUsagePage,
  CouponUseInput,
  PromotionCoupon
} from './coupons.types'

/** 作品推广券（我的推广券、使用、使用记录与效果）与折扣券活动。 */
export interface CouponsService {
  /** 按有效期从早到晚。 */
  coupons(page: PageQuery): Promise<Result<Page<PromotionCoupon>>>
  texts(): Promise<Result<CouponTexts>>
  /** 只展示 60 天内的使用记录（平台规则）。 */
  usages(page: PageQuery): Promise<Result<CouponUsagePage>>
  effect(id: string): Promise<Result<CouponEffect>>
  /** 可推广的手机版作品，按名称搜索，最多 10 条。 */
  candidates(keyword: string): Promise<Result<CouponCandidate[]>>
  use(input: CouponUseInput): Promise<Result<null>>
  activities(): Promise<Result<CouponActivity[]>>
  /** 报名后不能撤销。 */
  joinActivity(activityId: string, discount: number): Promise<Result<null>>
}

const map = <T, U>(result: Result<T>, fn: (value: T) => U): Result<U> => mapOk(result, (v) => fn(v))

type Query = Record<string, string | number | undefined>

export function createCouponsService(transport: Transport): CouponsService {
  const get = (path: string, query?: Query) => transport.request({ method: 'GET', path, query })
  const post = async (path: string, body: unknown) =>
    map(await transport.request({ method: 'POST', path, body }), () => null)
  return {
    coupons: async (page) =>
      map(await get(getPromotionCoupon.path(), { ...page, order: 'ASC' }), toCouponPage),
    texts: async () =>
      map(await get(getCommonConfig.path('promotion_coupon_setting')), (d) =>
        toCouponTexts(asRecord(d)['setting'])
      ),
    usages: async (page) =>
      map(await get(getPromotionCouponRecord.path(), { ...page }), toUsagePage),
    effect: async (id) => map(await get(getCouponDetail.path(id)), toCouponEffect),
    candidates: async (keyword) => {
      const query = { start: 0, span: 10, item_name: keyword, scene: 'promotion_coupon' }
      return map(await get(getApplyContent.path('pe'), query), toCandidates)
    },
    use: (input) => post(postUseCoupon.path(), toUseBody(input)),
    activities: async () => map(await get(getCouponActivity.path()), toCouponActivities),
    joinActivity: (activityId, discount) =>
      post(joinCouponActivity.path(), { activity_id: activityId, discount })
  }
}
