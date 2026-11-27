export type PromotionPlatform = 'pc' | 'pe'
export type PromotionMode = 'apply' | 'auction'

/** 推广位置：电脑版与手机版的轮播、弹窗与推荐位。 */
export type PromotionSlotKey =
  | 'wonderfulWorld'
  | 'fansPlatform'
  | 'gameCenter'
  | 'popupWindow'
  | 'componentCenter'
  | 'hotItem'
  | 'resourceCenter'
  | 'peGame'

export interface PromotionSlot {
  readonly key: PromotionSlotKey
  readonly platform: PromotionPlatform
  readonly applyPositionId: string
  readonly auctionPositionId?: string
  /** 素材固定尺寸与大小上限；近期推荐没有素材。 */
  readonly image: PromotionImageSpec | null
  /** 只在每周五至周日展示。 */
  readonly weekendOnly?: boolean
  /** 申请时传 special_promotion=true。 */
  readonly specialPromotion?: boolean
  /** 网页端没有入口，只能从我的申请里修改已有申请。 */
  readonly revisionOnly?: boolean
  /** 可选的申请内容类型；网络服在电脑版为 multi，手机版为 pe_multi。 */
  readonly categories: readonly PromotionContentCategory[]
}

export interface PromotionImageSpec {
  readonly width: number
  readonly height: number
  readonly maxBytes: number
}

export interface PromotionSwitches {
  readonly pcAuction: boolean
  readonly peAuction: boolean
  readonly pcComponent: boolean
  readonly pcHotItem: boolean
  readonly showDiamondContent: boolean
  readonly limits: {
    readonly pcApply: boolean
    readonly pcAuction: boolean
    readonly peApply: boolean
    readonly peAuction: boolean
  }
}

export interface PromotionPositionInfo {
  readonly id: string
  /** 竞拍保证金（元）。 */
  readonly deposit: number
  readonly startingPrice: number | null
  readonly endingPrice: number | null
  /** 竞拍须知。 */
  readonly bidInstruction: string
}

/** 各位置的说明文字（运营配置 promotion_banner_positions_text）。 */
export interface PositionText {
  readonly applyInstruction: string
  readonly depositInstruction: string
}

export interface EligibilityResult {
  readonly weeks: readonly WeekEligibility[]
  /** 竞拍资格查询会返回能否缴纳保证金；申请资格查询恒为 true。 */
  readonly canPayDeposit: boolean
}

/** 不能参与的原因：信用分不足、近 3 周内有申请、能力贡献等级不够；其余为 other。 */
export type IneligibleReasonKind = 'creditScore' | 'recentApplication' | 'contribution' | 'other'

/** 某一周能否申请或竞拍；weekStart 为该周周一 0 点的毫秒时间戳。 */
export interface WeekEligibility {
  readonly weekStart: number
  readonly permitted: boolean
  /** 平台给出的原因原文。 */
  readonly reason: string
  /** 网页端把前三类原因改写成短提示，other 原样显示。 */
  readonly reasonKind: IneligibleReasonKind
  /** 近 3 周内有申请记录。 */
  readonly recentlyApplied: boolean
}

export interface DepositInfo {
  /** 已交保证金（元）。 */
  readonly amount: number
  readonly refundable: boolean
  /** 平台要求先阅读并同意推广位协议。 */
  readonly agreementRequired: boolean
}

export type PromotionContentCategory = 'comp' | 'multi' | 'pe' | 'pe_multi'

export interface PromotionContentItem {
  readonly itemId: string
  readonly itemName: string
  readonly category: PromotionContentCategory
  /** 不为空时不能选择。 */
  readonly rejectReason: string
}

export interface PromotionApplicationInput {
  readonly positionId: string
  /** 所选周的周一 0 点，毫秒。 */
  readonly weekStart: number
  readonly itemId: string
  readonly itemCategory: PromotionContentCategory
  readonly imageUrl: string
  /** 只有发烧平台填写推送标题（≤15 字）与推送内容（≤50 字）。 */
  readonly pushTitle?: string
  readonly pushContent?: string
  readonly activity?: string
  readonly feature?: string
  readonly update?: string
  readonly extra: string
  readonly specialPromotion: boolean
  /** 竞拍出价（整数元）；申请时不填。 */
  readonly bid?: number
}

export type HotItemKind = 'newGame' | 'activity'

/** 游戏中心近期推荐：只能推荐电脑版网络游戏。 */
export interface HotItemInput {
  readonly kind: HotItemKind
  readonly weekStart: number
  readonly itemId: string
  /** 网络游戏特色情况。 */
  readonly feature: string
  /** 周更新内容或活动描述。 */
  readonly update: string
  readonly extra: string
}

export type PromotionApplicationStatus =
  | 'init'
  | 'reviewingFirst'
  | 'reviewingSecond'
  | 'reviewing'
  | 'payable'
  | 'auctionSuccess'
  | 'auctionFail'
  | 'ready'
  | 'rejected'
  | 'payOvertime'
  | 'autoOffline'
  | 'forceOffline'
  | 'cancelled'
  | 'toModify'
  | 'unselected'
  | 'unknown'

export interface PromotionApplication {
  readonly id: string
  readonly appliedAt: number | null
  /** 申请时选择的周（周一 0 点），修改申请时原样提交。 */
  readonly weekStart: number | null
  /** 展示时间段：发烧平台从周五算起；近期推荐新服一个月、近期活动两周，其余一周。 */
  readonly startAt: number | null
  readonly endAt: number | null
  readonly slot: PromotionSlotKey | 'hotItemNewGame' | 'hotItemActivity' | 'unknown'
  readonly positionId: string
  readonly status: PromotionApplicationStatus
  readonly itemName: string
  readonly itemId: string
  readonly itemCategory: string
  readonly extra: string
  readonly bid: number | null
  readonly won: boolean
  /** 推广数据的补充说明。 */
  readonly usedDesc: string
  /** 进入替补队列后可以转为竞拍（仅一次）。 */
  readonly canSwitchToAuction: boolean
  readonly hasReport: boolean
  readonly invoiceStatus: string
  /** 申请内容（HTML），发烧平台没有前三项。 */
  readonly activityHtml: string
  readonly featureHtml: string
  readonly updateHtml: string
  readonly pushTitle: string
  readonly pushContent: string
  readonly imageUrl: string
  readonly peImageUrl: string
  /** 审核结果的具体原因。 */
  readonly explanation: string
}

/** 列表上显示的状态：待上线的申请在推广周内显示“展示中”，周期过后显示“展示完成”，其余过期的显示“已过期”。 */
export type PromotionDisplayStatus = PromotionApplicationStatus | 'showing' | 'shown' | 'expired'

export interface PositionApplicationRow {
  readonly applicationId: string
  readonly developerName: string
  readonly itemName: string
  readonly bid: number | null
  readonly won: boolean
  /** 平台的开票状态文案，原样显示。 */
  readonly invoiceStatus: string
  /** 状态为“申请发票”时可以在线申请开票。 */
  readonly canApplyInvoice: boolean
}

export interface AuctionHistoryQuery {
  readonly fromMonth?: string
  readonly toMonth?: string
  readonly minBid?: number
  readonly maxBid?: number
}

export interface AuctionHistoryRow {
  readonly startAt: number | null
  readonly bid: number
}

export interface PromotionReport {
  readonly itemName: string
  readonly startAt: number | null
  readonly endAt: number | null
  /** 推广期间作品获得的钻石收益。 */
  readonly diamonds: number
  /** 推广位带来的曝光占比与点击占比，百分数（36 表示 36%），网页端直接拼上 %。 */
  readonly exposurePercent: number
  readonly clickPercent: number
}

export interface InvoiceInput {
  readonly titleType: 'individual' | 'company'
  readonly kind: 'ordinary' | 'special'
  readonly title: string
  readonly taxpayerId: string
  readonly receiver: string
  readonly receiverPhone: string
  readonly receiverAddress: string
  /** 仅增值税专用发票需要。 */
  readonly company?: {
    readonly address: string
    readonly phone: string
    readonly bankAccount: string
    readonly bank: string
  }
}

export interface BillCreated {
  readonly billId: string
}
