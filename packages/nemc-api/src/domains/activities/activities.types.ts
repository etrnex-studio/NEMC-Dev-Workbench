/** 折扣特卖：0 折扣专题、1 特卖活动、2 满减特卖。 */
export type DiscountActivityType = 'discount' | 'sale' | 'rebate' | 'unknown'

export interface DiscountPartition {
  readonly id: string
  readonly name: string
  readonly ruleHtml: string
}

/** 一个报名分组：门槛与折扣区间。 */
export interface DiscountGroup {
  readonly moduleId: string
  /** 允许参加的资源类型码，对应 mc_consts 中 pri_type.pe 的 id。 */
  readonly itemTypes: readonly number[]
  /** 折扣百分比区间，80 表示八折。 */
  readonly minDiscount: number
  readonly maxDiscount: number
  /** 折后最低价（钻石），低于它只提醒，不拦截。 */
  readonly minPrice: number
  /** 满减特卖的“满 threshold 减 amount”。 */
  readonly rebate: { readonly threshold: number; readonly amount: number } | null
  /** 满减特卖结束后多少天内不能把价格调得低于活动价。 */
  readonly priceLockDays: number | null
  /** 首次上架时间窗口（毫秒）。 */
  readonly firstOnlineFrom: number | null
  readonly firstOnlineTo: number | null
}

export interface DiscountActivity {
  readonly id: string
  readonly name: string
  readonly type: DiscountActivityType
  readonly beginAt: number | null
  readonly endAt: number | null
  readonly applyEndAt: number | null
  readonly instructionHtml: string
  readonly partitions: readonly DiscountPartition[]
  readonly groups: readonly DiscountGroup[]
}

export interface ActivityCandidate {
  readonly itemId: string
  readonly itemName: string
  readonly price: number
  /** diamond 或 point（绿宝石）。 */
  readonly priceType: string
  /** 参与了广告计划；报名折扣特卖会自动退出广告计划，作品活动不能参加。 */
  readonly inAdPlan: boolean
}

export type ActivityJoinStatus = 'reviewing' | 'accept' | 'reject' | 'init' | 'unknown'

export interface DiscountJoinedItem {
  readonly itemId: string
  readonly itemName: string
  readonly price: number
  readonly status: ActivityJoinStatus
  readonly discount: number
  readonly partitionId: string
  readonly partitionStatus: ActivityJoinStatus
}

export interface DiscountJoinInput {
  readonly activityId: string
  readonly moduleId: string
  readonly itemIds: readonly string[]
  readonly discount: number
  /** 不加入发现分区时为空字符串。 */
  readonly partitionId: string
  /** 最多 200 字。 */
  readonly intro: string
}

export interface ReviewActivitySummary {
  readonly id: string
  readonly name: string
  readonly beginAt: number | null
  readonly endAt: number | null
  readonly applyEndAt: number | null
  readonly instructionHtml: string
  /** 头图地址；没有时为空字符串。 */
  readonly bannerUrl: string
  /** 设置了外链的活动直接打开外部页面。 */
  readonly outerLink: string | null
}

export interface ReviewActivityModule {
  readonly id: string
  readonly name: string
  readonly descriptionHtml: string
}

export interface ReviewActivityDetail {
  readonly id: string
  readonly name: string
  readonly beginAt: number | null
  readonly endAt: number | null
  readonly applyEndAt: number | null
  readonly descriptionHtml: string
  readonly modules: readonly ReviewActivityModule[]
}

export interface ReviewJoinedItem {
  readonly itemName: string
  readonly status: ActivityJoinStatus
}

/** filepicker 上传凭证：body 为上传响应的 JSON，sign 为响应头签名。 */
export interface UploadVoucher {
  readonly body: string
  readonly fileType: 'image' | 'video'
  readonly sign: string
}

export interface ReviewJoinInput {
  readonly itemId: string
  /** 作品介绍（HTML），必填。 */
  readonly introHtml: string
  /** 最多 3 张宣传图。 */
  readonly images: readonly UploadVoucher[]
  readonly video: { readonly voucher: UploadVoucher; readonly size: number } | null
}
