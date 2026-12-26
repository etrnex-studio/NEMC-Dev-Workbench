/** 手机版组件上架管理的语义类型；字段来源见 docs/internal/platform/features/components.md §3。 */
import type { PageQuery } from '../../mapping/read'

/** 列表“状态”列（§3.2）；三种“系统处理中”分别保留，按钮条件不同。 */
export type ListingStatus =
  | 'online'
  | 'accepted'
  | 'rejected'
  | 'reviewing'
  | 'preparing'
  | 'draft'
  | 'scheduled'
  | 'selfTest'
  | 'selfTestPreparing'
  | 'onlinePreparing'
  | 'unknown'

/** 列表筛选中可选的状态。 */
export type ListingFilterStatus =
  'online' | 'accepted' | 'rejected' | 'reviewing' | 'preparing' | 'draft' | 'scheduled'

/** 定价类型；customDiamond 为官方账号的自定义钻石。 */
export type ListingPriceType =
  'diamond' | 'point' | 'free' | 'nosale' | 'gift' | 'customDiamond' | 'unknown'

export type ListingSortKey =
  'name' | 'type' | 'ratingLevel' | 'createdAt' | 'submittedAt' | 'status'

export interface ListingSort {
  readonly key: ListingSortKey
  readonly order: 'asc' | 'desc'
}

export interface ListingQuery extends PageQuery {
  readonly keyword: string
  readonly statuses: readonly ListingFilterStatus[]
  /** 资源类别码（pri_type）。 */
  readonly types: readonly number[]
  /** 是否加入模组畅玩计划；null 为不限。 */
  readonly playPlan: boolean | null
  readonly sort: ListingSort | null
}

/** 单次性能免审的进度。 */
export type PerfExemptState = 'submitted' | 'accepted' | 'none'

export interface LobbyConfig {
  readonly selfTest: string
  readonly obt: string
  readonly note: string
}

export interface LobbySortKeys {
  readonly selfTest: readonly string[]
  readonly obt: readonly string[]
}

/** 列表的一行；时间均为毫秒。 */
export interface ListingRow {
  readonly id: string
  readonly name: string
  /** 资源类别码（pri_type）：1 地图、2 AddOn、3 材质光影、4 皮肤、5 礼包、6 联机大厅、7 个性化、9 前置模组。 */
  readonly type: number
  readonly ratingLevel: string
  readonly createdAt: number | null
  readonly submittedAt: number | null
  readonly onlineAt: number | null
  readonly status: ListingStatus
  /** 双端同步（sync_pc_flag）。 */
  readonly syncPc: boolean
  readonly priceType: ListingPriceType
  /** 定价档位；-100 为尚未设置。 */
  readonly priceRank: number
  readonly earlyAccess: boolean
  /** 试玩模组子行。 */
  readonly demo: { readonly id: string; readonly name: string } | null
  readonly weakOffline: boolean
  /** 双端同步时电脑版一侧的弱下架设置。 */
  readonly pcWeakOffline: boolean
  /** 被平台弱下架（ori_weak_offline），可查看下架反馈。 */
  readonly platformOffline: boolean
  readonly platformOfflineReasonHtml: string
  readonly scheduledAt: number | null
  readonly canCreatePcSync: boolean
  readonly canUpdatePc: boolean
  readonly suitsPc: boolean
  /** 机审排队位置；0 为不在队列中。 */
  readonly queuePosition: number
  readonly urgent: boolean
  readonly perfExemptState: PerfExemptState
  readonly perfExemptUsed: number
  readonly perfServiceAvailable: boolean
  /** 性能优化服务进度：1 可申请、2 排队中、3 评估中、4 追问期。 */
  readonly perfServiceStatus: number
  readonly memoryWarning: boolean
  /** 峰值内存，单位 MB。 */
  readonly memorySize: number
  readonly lobbyConfig: LobbyConfig | null
  readonly lobbySortKeys: LobbySortKeys
  readonly relatedItemId: string
  /** 关联的电脑版组件尚未申请弱下架（relate_item_weak_offline 严格为 false）。 */
  readonly relatedPendingOffline: boolean
}

/** users/me 中上架管理用到的开关与额度；不含人身信息。 */
export interface ListingAccount {
  readonly official: boolean
  readonly canSyncPc: boolean
  /** 今日剩余免审弱下架次数。 */
  readonly weakOfflineRemain: number
  /** 每月可申请单次性能免审的次数。 */
  readonly perfExemptMonthly: number
  readonly canViewData: boolean
  /** 为真时，上架 3 天内再次提审需要确认（平台字段 unlimit_review_limit，语义与命名相反）。 */
  readonly repeatReviewCheck: boolean
  readonly urgentRemain: number
  readonly prerequisiteSwitch: boolean
  readonly usePriceRank: boolean
  readonly maintainRedDot: boolean
  readonly canSetConflictNotify: boolean
  readonly perfServiceRemain: number
  /** 账号类型为 other_individual，决定畅玩计划协议的版本。 */
  readonly individual: boolean
  readonly channelPrice: boolean
  readonly canSetOfficialItem: boolean
  readonly canSetDlc: boolean
}

export interface ReviewFeedback {
  readonly html: string
  readonly rich: boolean
  readonly packErrorCode: number
}

export interface MaintainItem {
  readonly id: string
  readonly name: string
  /** 平台原样给出的日期文本。 */
  readonly updatedAt: string
  readonly feedbackCount: number
}

/** 提审额度条目（GET items/submission-quota）；limit 为 0 表示不限制。 */
export interface SubmissionQuotaItem {
  readonly platform: string
  /** 额度池标识：skin（皮肤类）、nonSkin（非皮肤类），未收录值原样保留。 */
  readonly pool: string
  readonly used: number
  readonly limit: number
}

export interface ListingPriceRank {
  readonly price: number
  readonly canDiscount: boolean
  readonly minDiscount: number
}

export interface PriceSetting {
  /** new_price_rank_switch 为 "1"。 */
  readonly rankSwitch: boolean
  readonly ranks: readonly ListingPriceRank[]
  readonly adjustTipHtml: string
}

export interface ItemPrice {
  readonly priceType: ListingPriceType
  readonly price: number
  readonly priceRank: number
  readonly channelPrice: number
  readonly channelPriceRank: number
}

/** 定价调整；priceRank 缺省时按旧版只提交类型与价格。 */
export interface PriceChange {
  readonly priceType: ListingPriceType
  readonly price: number
  readonly priceRank?: number
  readonly channelPrice?: number
  readonly channelPriceRank?: number
}

export interface ConflictNotify {
  /** 1 仅接收本账号模组冲突报告，2 接收全平台冲突报告。 */
  readonly mode: 1 | 2
  /** 检测范围；0 为全部。 */
  readonly scopes: readonly number[]
}

export interface ListingReviewInput {
  readonly text: string
  /** 已确认排队过长的提示。 */
  readonly confirmQueue: boolean
  readonly conflict: ConflictNotify | null
}

/** needConfirm 为真时请求没有生效，需要用户确认排队后重新提交。 */
export interface QueueCheck {
  readonly needConfirm: boolean
  readonly queueLength: number
}

export type OpPlatform = 'pe' | 'pc' | 'all'

export interface OnlineInput {
  /** 定时上架时间（毫秒）；null 为现在上架。 */
  readonly at: number | null
  /** 双端同步组件的操作端；非双端为 null。 */
  readonly platform: OpPlatform | null
}

/** 保证金不足时平台在失败响应中给出需要缴纳的金额（元）。 */
export interface OnlineOutcome {
  readonly depositRequired: number | null
}

export type PerfServiceAction = 'apply' | 'question' | 'cancel'

export interface PerfServiceInput {
  readonly action: PerfServiceAction
  readonly feedback: string
  readonly images: readonly { readonly name: string; readonly url: string }[]
}

export type LobbyEnv = 'selfTest' | 'obt'

export interface SortKeyChange {
  readonly add: boolean
  readonly env: LobbyEnv
  readonly key: string
}

export interface PlayPlanJoin {
  /** 期限月数：6、12、36，0 为永久。 */
  readonly months: number
  readonly ids: readonly string[]
}

/** 折扣时段；时间为毫秒，折扣为百分数（80 表示八折）。 */
export interface ListingDiscount {
  readonly discount: number
  readonly vipDiscount: number
  readonly beginAt: number | null
  readonly endAt: number | null
}

export interface ListingResourceFile {
  readonly name: string
  /** 上传时选择了“提升版本”。 */
  readonly addVersion: boolean
}

export interface ListingDemoResource {
  readonly id: string
  readonly name: string
  readonly type: number
  /** 试用时长，单位秒。 */
  readonly trialDuration: number
  readonly trialDeadline: number | null
  readonly files: readonly ListingResourceFile[]
}

export interface ListingVideo {
  readonly url: string
  readonly coverUrl: string
  readonly size: number
}

/** 详情页（docs/internal/platform/features/components.md §4.6）用到的字段。 */
export interface ListingDetail {
  readonly id: string
  readonly name: string
  readonly status: ListingStatus
  readonly version: string
  readonly normalNumber: string
  readonly vanityNumber: string
  readonly mainCity: boolean
  readonly domainServer: boolean
  readonly innerScheduledAt: number | null
  readonly collectionName: string
  readonly vipOnly: boolean
  readonly officialItem: boolean
  readonly seasonMod: boolean
  readonly playPlan: boolean
  readonly playPlanMonths: number
  readonly original: boolean
  readonly proofImageUrl: string
  readonly dyeingOrigin: boolean
  readonly dyeingRelation: readonly { readonly id: string; readonly count: number }[]
  readonly dyeing: string
  readonly relatedItemId: string
  readonly jointActivity: { readonly show: string; readonly tags: readonly string[] } | null
  readonly tags: readonly string[]
  readonly prerequisites: readonly string[]
  readonly price: ItemPrice
  /** 看广告可获取所需次数；0 为不支持。 */
  readonly adCount: number
  readonly discounts: readonly ListingDiscount[]
  readonly activityDesc: string
  readonly type: number
  readonly subType: number
  readonly secondType: number
  readonly labels: readonly number[]
  readonly rarity: number
  readonly antiCheat: boolean
  readonly achievement: boolean
  readonly lobbyTags: readonly number[]
  readonly trialDuration: number
  readonly modVersion: string
  readonly bodyType: string
  readonly files: readonly ListingResourceFile[]
  readonly demo: ListingDemoResource | null
  readonly infoHtml: string
  readonly updateSummary: string
  readonly images: readonly { readonly slotId: number; readonly url: string }[]
  readonly bannerUrl: string
  readonly videos: readonly ListingVideo[]
}

/** mc_consts 中详情页用到的名称表，键为平台编号。 */
export interface ListingConsts {
  readonly types: Readonly<Record<number, string>>
  readonly subTypes: Readonly<Record<number, string>>
  readonly secondTypes: Readonly<Record<number, string>>
  readonly labels: Readonly<Record<number, string>>
  readonly slots: readonly { readonly id: number; readonly title: string }[]
  readonly rarities: Readonly<Record<number, string>>
  readonly lobbyTags: Readonly<Record<number, string>>
  /** 键为次类别 ID，值为体型 ID（转字符串）到标题的映射。 */
  readonly bodyTypes: Readonly<Record<number, Readonly<Record<string, string>>>>
}
