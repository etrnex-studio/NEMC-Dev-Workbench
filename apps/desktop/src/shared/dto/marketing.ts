/** 平台功能页（推广位、周末秒杀、批量赠送、活动）的视图模型；语义类型复用 nemc-api，只做 import type。 */
import type {
  EligibilityResult,
  PromotionDisplayStatus,
  ActivityCandidate,
  DiscountActivity,
  DiscountJoinedItem,
  DiscountJoinInput,
  ReviewActivitySummary,
  ReviewJoinedItem,
  BatchGiftCreated,
  BatchGiftDetail,
  BatchGiftOrder,
  BatchGiftOrderQuery,
  DepositInfo,
  FlashSaleApplication,
  FlashSaleItem,
  HotItemInput,
  InvoiceInput,
  ItemIneligibility,
  Page,
  PositionApplicationRow,
  PromotionApplication,
  PromotionApplicationInput,
  PromotionContentCategory,
  PromotionContentItem,
  PromotionMode,
  PromotionPlatform,
  PromotionPositionInfo,
  PromotionReport,
  PromotionSlot,
  PromotionSlotKey,
  PromotionSwitches,
  AuctionHistoryQuery,
  AuctionHistoryRow,
  WeekEligibility,
  BillCreated,
  SubmitOutcome
} from '@workbench/nemc-api'

export type {
  PromotionSlotKey,
  EligibilityResult,
  PromotionDisplayStatus,
  ActivityCandidate,
  DiscountJoinedItem,
  DiscountJoinInput,
  ReviewJoinedItem,
  AuctionHistoryQuery,
  AuctionHistoryRow,
  BatchGiftCreated,
  BatchGiftDetail,
  BatchGiftOrder,
  BatchGiftOrderQuery,
  BillCreated,
  DepositInfo,
  FlashSaleApplication,
  HotItemInput,
  InvoiceInput,
  Page,
  PositionApplicationRow,
  PromotionApplicationInput,
  PromotionContentCategory,
  PromotionContentItem,
  PromotionMode,
  PromotionPlatform,
  PromotionReport,
  PromotionSlot,
  SubmitOutcome,
  WeekEligibility
}

export interface PageRequest {
  readonly start: number
  readonly span: number
}

/** 是否登录、当前账号是否为演示账号。 */
export interface MarketingContext {
  readonly signedIn: boolean
  readonly demo: boolean
}

export interface PromotionOverview {
  readonly slots: readonly PromotionSlot[]
  readonly switches: PromotionSwitches
  readonly positions: readonly PromotionPositionInfo[]
  readonly deposit: DepositInfo
  readonly tutorialUrl: string
  /** 已申请过时的二次确认文案，{{position}} 会被替换为电脑版或手机版。 */
  readonly applyTip: string
  /** 保证金不能缴纳时的原因。 */
  readonly auctionCondition: string
  /** 首屏弹窗位置开放的时间（毫秒）；null 表示没有配置。 */
  readonly popupOpensAt: number | null
}

interface FlashSaleDay {
  /** YYYYMMDD */
  readonly date: string
  readonly used: number
  readonly full: boolean
}

export interface FlashSaleCalendar {
  readonly dailyLimit: number
  readonly days: readonly FlashSaleDay[]
  readonly rules: {
    readonly minQuantity: number
    readonly maxQuantity: number
    readonly quantityStep: number
    readonly salePrice: number
    readonly minPrice: number
  }
}

export interface FlashSaleItemCheck {
  readonly item: FlashSaleItem
  /** 不能报名的原因；可以报名时为 null。 */
  readonly ineligibility: ItemIneligibility | null
}

export interface UploadedImage {
  readonly url: string
  readonly fileName: string
}

export type AgreementText = {
  readonly type: string
  /** 已去掉 HTML 标签的纯文本。 */
  readonly text: string
}

export type ContentSearch = PageRequest & {
  readonly category: PromotionContentCategory
  readonly keyword: string
  readonly specialPromotion: boolean
}

/** 折扣特卖：平台 HTML 已在主进程转成纯文本。 */
export type DiscountActivityView = Omit<DiscountActivity, 'instructionHtml' | 'partitions'> & {
  readonly instruction: string
  readonly partitions: readonly {
    readonly id: string
    readonly name: string
    readonly rule: string
  }[]
}

export interface DiscountView {
  readonly activity: DiscountActivityView | null
  /** 手机版资源类型码到名称。 */
  readonly itemTypes: Readonly<Record<number, string>>
}

export interface DiscountGroupView {
  readonly candidates: readonly ActivityCandidate[]
  readonly joined: readonly DiscountJoinedItem[]
}

export type ReviewActivityItem = Omit<ReviewActivitySummary, 'instructionHtml'> & {
  readonly instruction: string
}

export interface ReviewActivityView {
  readonly id: string
  readonly name: string
  readonly beginAt: number | null
  readonly endAt: number | null
  readonly applyEndAt: number | null
  readonly description: string
  readonly modules: readonly {
    readonly id: string
    readonly name: string
    readonly description: string
  }[]
}

export interface ReviewModuleView {
  readonly candidates: readonly ActivityCandidate[]
  readonly joined: readonly ReviewJoinedItem[]
}

/** 上传结果的本地引用；带签名的上传凭证只保存在主进程。 */
export interface UploadRef {
  readonly uploadId: string
  readonly fileName: string
  readonly size: number
  /** 图片的预览地址；视频或地址不可显示时为空。 */
  readonly previewUrl: string
}

export interface ReviewJoinRequest {
  readonly activityId: string
  readonly moduleId: string
  readonly itemId: string
  /** 作品介绍（富文本，主进程按编辑器白名单校验）。 */
  readonly introHtml: string
  readonly imageIds: readonly string[]
  readonly videoId: string | null
}

/** 我的申请的一行：申请内容为清洗后的富文本，display 为按当前时间换算后的显示状态。 */
export type PromotionApplicationView = PromotionApplication & {
  readonly display: PromotionDisplayStatus
}
