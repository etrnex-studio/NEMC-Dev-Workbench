/** 活跃激励专区、作品推广券与折扣券活动的视图类型；平台 HTML 已在主进程转成纯文本。 */
import type {
  CouponActivityApply,
  CouponCandidate,
  CouponEffect,
  CouponUsagePage,
  IncentiveHistoryRow,
  IncentiveJoinState,
  IncentiveStep,
  IncentiveSubmittedItem,
  IncentiveTag,
  IncentiveValidItem,
  Page,
  PromotionCoupon
} from '@workbench/nemc-api'

export type {
  CouponCandidate,
  CouponEffect,
  CouponUsagePage,
  IncentiveHistoryRow,
  IncentiveSubmittedItem,
  IncentiveTag,
  IncentiveValidItem,
  Page,
  PromotionCoupon
}

/** 公告与横幅的跳转：外链与网页端站内页都用系统浏览器打开；没有可打开的地址时为 null。 */
export interface IncentiveNoticeView {
  readonly text: string
  readonly url: string | null
}

export interface IncentiveBannerView {
  readonly image: string
  readonly url: string | null
}

export interface IncentiveOverview {
  readonly demo: boolean
  /** 本月激励金（users/me 的 cur_month_incentive_fund）。 */
  readonly monthFund: number
  /** 需要先同意开发者激励计划服务协议才能进入活动详情。 */
  readonly agreementRequired: boolean
  readonly notices: readonly IncentiveNoticeView[]
  readonly noticeIntervalSec: number
  readonly banners: readonly IncentiveBannerView[]
  /** 可见标签，按权重排序；第一个为默认标签。 */
  readonly tags: readonly IncentiveTag[]
}

export interface IncentiveActivityCard {
  readonly id: string
  readonly name: string
  readonly bannerUrl: string
  readonly joined: boolean
  readonly beginAt: number | null
  readonly endAt: number | null
  readonly tags: readonly IncentiveTag[]
  readonly introduce: string
}

export interface IncentiveActivityView {
  readonly id: string
  readonly name: string
  readonly needsSignUp: boolean
  readonly beginAt: number | null
  readonly endAt: number | null
  readonly signUpBeginAt: number | null
  readonly signUpEndAt: number | null
  readonly introduceTime: number
  readonly reward: string
  readonly condition: string
  readonly introduce: string
  readonly introduceEx: string
  readonly notice: string
  readonly submitTips: string
  readonly steps: readonly IncentiveStep[]
  readonly joinState: IncentiveJoinState
  readonly canJoin: boolean
  readonly needSubmitItem: boolean
  readonly submitMax: number
  readonly submitted: readonly IncentiveSubmittedItem[]
}

export interface IncentiveValidItemsRequest {
  readonly id: string
  readonly start: number
  readonly span: number
  readonly itemId: string
  readonly itemName: string
}

export interface IncentiveSubmitRequest {
  readonly id: string
  readonly action: 'add' | 'remove'
  readonly itemIds: readonly string[]
}

/** 推广券页头部：说明文字与三个计数。 */
export interface CouponOverview {
  readonly couponCount: number
  readonly recordCount: number
  readonly usingCount: number
}

export interface CouponUseContext {
  /** 全部可用的推广券，按有效期从早到晚。 */
  readonly coupons: readonly PromotionCoupon[]
}

export interface CouponUseRequest {
  readonly startAt: number
  readonly itemId: string
  readonly couponIds: readonly string[]
}

export interface CouponActivityItemView {
  readonly itemId: string
  readonly itemName: string
  readonly typeName: string
  readonly subTypeName: string
}

export interface CouponActivityView {
  readonly id: string
  readonly name: string
  readonly instruction: string
  readonly beginAt: number | null
  readonly endAt: number | null
  readonly minDiscount: number
  readonly maxDiscount: number
  readonly effectType: string
  readonly items: readonly CouponActivityItemView[]
  readonly apply: CouponActivityApply | null
}
