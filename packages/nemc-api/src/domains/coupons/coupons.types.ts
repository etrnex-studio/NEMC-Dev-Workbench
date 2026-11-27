/** 作品推广券与折扣券活动（docs/internal/platform/features/incentive-coupons.md）。 */

export interface PromotionCoupon {
  readonly id: string
  readonly name: string
  readonly description: string
  /** coupon_type 原值；网页端只认识 month（月度奖励贡献）。 */
  readonly type: string
  readonly expireAt: number | null
}

/** 推广券页的说明文字（setting/common 的 promotion_coupon_setting，HTML）。 */
export interface CouponTexts {
  readonly emptyHtml: string
  readonly instructionHtml: string
  readonly useInstructionHtml: string
}

/** 一次推广（使用记录）；id 即“推广任务”编号，也用于查询推广效果。 */
export interface CouponUsage {
  readonly id: string
  readonly itemName: string
  readonly startAt: number | null
  readonly hasData: boolean
}

export interface CouponUsagePage {
  readonly items: readonly CouponUsage[]
  readonly total: number
  /** 正在曝光中的推广数。 */
  readonly using: number
}

export interface CouponEffect {
  readonly id: string
  readonly itemName: string
  readonly startAt: number | null
  readonly type: string
  readonly expireAt: number | null
  /** 以下倍数缺失时为 null。 */
  readonly shownUpRate: number | null
  readonly diamondAmountUpRate: number | null
  readonly clickUpRate: number | null
  readonly buyUpRate: number | null
  readonly diamondUpRate: number | null
  /** 曝光质量的文字评价，例如“优于”“劣于”，原样显示。 */
  readonly exposureQuality: string
  /** 评价含“优”为 better，含“劣”为 worse，否则为 neutral。 */
  readonly exposureLevel: 'better' | 'worse' | 'neutral'
  readonly usedDesc: string
}

export interface CouponCandidate {
  readonly itemId: string
  readonly itemName: string
  /** 不能推广的原因；非空时不可选。 */
  readonly rejectReason: string
}

export interface CouponUseInput {
  /** 推广开始日（本地零点）的毫秒时间戳；提交时换成秒。 */
  readonly startAt: number
  readonly itemId: string
  readonly couponIds: readonly string[]
}

export interface CouponActivityItem {
  readonly itemId: string
  readonly itemName: string
  readonly priType: number
  readonly subType: number
}

export interface CouponActivityApply {
  readonly discount: number
  /** reviewing 已提交、reject 未能参与，其余视为通过。 */
  readonly status: string
}

export interface CouponActivity {
  readonly id: string
  readonly name: string
  readonly instruction: string
  readonly beginAt: number | null
  readonly endAt: number | null
  readonly minDiscount: number
  readonly maxDiscount: number
  /** all 全体玩家、vip 会员、fans 粉丝。 */
  readonly effectType: string
  /** 为空表示本账号下所有钻石模组都参与。 */
  readonly items: readonly CouponActivityItem[]
  readonly apply: CouponActivityApply | null
}
