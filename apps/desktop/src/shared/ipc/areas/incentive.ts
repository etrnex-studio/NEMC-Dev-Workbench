/** 活跃激励专区、作品推广券与折扣券活动的 IPC 契约与通道白名单。 */
import type {
  CouponActivityView,
  CouponCandidate,
  CouponEffect,
  CouponOverview,
  CouponUsagePage,
  CouponUseContext,
  CouponUseRequest,
  IncentiveActivityCard,
  IncentiveActivityView,
  IncentiveHistoryRow,
  IncentiveOverview,
  IncentiveSubmitRequest,
  IncentiveTag,
  IncentiveValidItem,
  IncentiveValidItemsRequest,
  Page,
  PromotionCoupon
} from '../../dto/incentive'

type PageRequest = { start: number; span: number }

export interface IncentiveContract {
  /** 未登录时为 null。 */
  'incentive:overview': { request: null; response: IncentiveOverview | null }
  'incentive:activities': {
    request: PageRequest & { tag: IncentiveTag }
    response: Page<IncentiveActivityCard>
  }
  'incentive:activity': { request: { id: string }; response: IncentiveActivityView }
  'incentive:sign-up': { request: { id: string }; response: null }
  'incentive:valid-items': {
    request: IncentiveValidItemsRequest
    response: Page<IncentiveValidItem>
  }
  'incentive:submit-items': { request: IncentiveSubmitRequest; response: null }
  'incentive:history': { request: PageRequest; response: Page<IncentiveHistoryRow> }
  'coupon:overview': { request: null; response: CouponOverview }
  'coupon:list': { request: PageRequest; response: Page<PromotionCoupon> }
  'coupon:use-context': { request: null; response: CouponUseContext }
  'coupon:candidates': { request: { keyword: string }; response: CouponCandidate[] }
  'coupon:use': { request: CouponUseRequest; response: null }
  'coupon:usages': { request: PageRequest; response: CouponUsagePage }
  'coupon:effect': { request: { id: string }; response: CouponEffect }
  'coupon-activity:list': { request: null; response: CouponActivityView[] }
  'coupon-activity:join': { request: { activityId: string; discount: number }; response: null }
}

export const INCENTIVE_CHANNELS = [
  'incentive:overview',
  'incentive:activities',
  'incentive:activity',
  'incentive:sign-up',
  'incentive:valid-items',
  'incentive:submit-items',
  'incentive:history',
  'coupon:overview',
  'coupon:list',
  'coupon:use-context',
  'coupon:candidates',
  'coupon:use',
  'coupon:usages',
  'coupon:effect',
  'coupon-activity:list',
  'coupon-activity:join'
] as const satisfies readonly (keyof IncentiveContract)[]
