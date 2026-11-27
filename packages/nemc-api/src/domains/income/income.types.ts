/** 收益管理的语义类型；字段来源与换算见 docs/internal/platform/features/data-income.md §5。 */

export type IncomeSortOrder = 'ASC' | 'DESC'

/** 收益查看列表的查询：服务端分页、排序与搜索；空值不发送。 */
export interface IncomeListQuery {
  /** 偏移量，从 0 开始。 */
  readonly start: number
  readonly span: number
  /** 排序列，取平台字段名对应的语义列。 */
  readonly sort?: IncomeListSort
  readonly order?: IncomeSortOrder
  readonly itemId?: string
  readonly itemName?: string
  /** 联机大厅的“ID/名称”模糊搜索。 */
  readonly keyword?: string
}

export type IncomeListSort =
  | 'itemId'
  | 'itemName'
  | 'createdAt'
  | 'startedAt'
  | 'month'
  | 'watchTimes'
  | 'downloadTimes'
  | 'cpmValue'
  | 'income'

/** 模组或联机大厅商品的一行，用于进入收益统计。 */
export interface IncomeItemRow {
  readonly itemId: string
  readonly itemName: string
  /** 上传时间（毫秒）；平台值无法识别时为 null。 */
  readonly createdAt: number | null
}

/** 广告计划的月度收益。 */
export interface AdvIncomeRow {
  readonly itemId: string
  readonly itemName: string
  /** 广告开始时间（毫秒）。 */
  readonly startedAt: number | null
  /** 平台原样的月份，例如 202610。 */
  readonly month: string
  readonly watchTimes: number
  readonly downloadTimes: number
  /** 当月单次视频播放价值；平台为 0 时表示暂未计算收益，记为 null。 */
  readonly cpmValue: number | null
  /** 当月结算收益；为 0 时同样记为 null。 */
  readonly income: number | null
}

/** 收益统计的对象：模组（pe）或联机大厅商品（lobby_incomes）。 */
export type IncomeTargetKind = 'pe' | 'lobby'

export interface IncomeTarget {
  readonly kind: IncomeTargetKind
  readonly itemId: string
}

export type RefundFilter = 309 | 310

/** 收益统计查询：起止为本地 0 点的毫秒值，含结束日当天。 */
export interface IncomeOrdersQuery {
  readonly from: number
  readonly to: number
  /** 309 退款中、310 已退款；不传表示全部。 */
  readonly refundStatus?: RefundFilter
  /** 以下四项只对联机大厅生效，空值不发送。 */
  readonly orderId?: string
  readonly playerId?: string
  readonly nickname?: string
  readonly productName?: string
}

export interface IncomeOrder {
  readonly orderId: string
  /** 排序用的下单时间（毫秒）。 */
  readonly createdAt: number | null
  /** 表格显示的时间（毫秒）。 */
  readonly shippedAt: number | null
  readonly playerId: string
  /** 价格类型代码：diamond、point、nosale、gift、free；其他值原样保留。 */
  readonly priceType: string
  readonly price: number | null
  readonly discount: string
  /** -1 表示不限购。 */
  readonly purchaseLimit: number | null
  /** 平台文案，例如 70%；没有时为空字符串。 */
  readonly shareRate: string
  readonly amount: number
  /** 消费币种：point_type 含“钻石”为钻石，否则为绿宝石。 */
  readonly currency: 'diamond' | 'emerald'
  /** 平台返回的订单状态文案，原样显示。 */
  readonly refundStatus: string
  /** 文案含“已退款”为 refunded，含其他“退款”为 refunding，否则为 normal。 */
  readonly refundState: 'refunded' | 'refunding' | 'normal'
  readonly shareAmount: number | null
  readonly productName: string
}

export interface IncomeOrders {
  readonly orders: readonly IncomeOrder[]
  readonly total: number
  readonly totalDiamonds: number
  readonly totalPoints: number
}

export interface IncomeOrderEvent {
  readonly name: string
  /** 发生时间（毫秒）；没有发生记录时为 null。 */
  readonly at: number | null
}

/** 收益页的运营说明（HTML 原文，由使用方转成纯文本）。 */
export interface IncomeInstructions {
  readonly settlementHtml: string
  readonly ordersHtml: string
}

export type SettlementStatus =
  'init' | 'fail' | 'applying' | 'pay_success' | 'pay_fail' | 'need_modify' | 'other'

/** 发票提交方式；未知值记为空字符串。 */
export type InvoiceMethod = 'individual_withhold' | 'individual_owned' | 'company_owned' | ''

export interface SettlementMonthIncome {
  readonly month: string
  readonly income: number | null
}

export interface SettlementDeduction {
  readonly itemId: string
  readonly amount: number | null
}

/** 某月某平台的结算记录；金额单位为元，缺失或为空时为 null。 */
export interface SettlementCell {
  readonly id: string
  readonly appliedAt: string
  readonly income: number | null
  readonly availableIncome: number | null
  readonly availableDetail: readonly SettlementMonthIncome[]
  /** 消耗钻石数。 */
  readonly totalDiamond: number | null
  readonly refunds: readonly SettlementDeduction[]
  readonly incentiveIncome: number | null
  readonly penaltyPaid: number | null
  readonly penaltyTotal: number | null
  readonly penalties: readonly SettlementDeduction[]
  readonly playPlanIncome: number | null
  readonly usageCost: number | null
  readonly tax: number | null
  readonly status: SettlementStatus
  readonly failReason: string
  readonly expressId: string
  /** 结算进度：0–4 为已完成步数，5 打款失败，6 审核未通过。 */
  readonly settleStep: number
  readonly invoiceMethod: InvoiceMethod
  readonly developerShare: number | null
  readonly exchangeRate: number | null
}

/** 按月合并后的一行：手机端与电脑端各一格，缺的一侧为 null。 */
export interface SettlementMonth {
  readonly month: string
  readonly pe: SettlementCell | null
  readonly pc: SettlementCell | null
}

export interface SettlementQuery {
  readonly start: number
  readonly span: number
  /** 按月份排序。 */
  readonly order: IncomeSortOrder
}

/** 结算详情；收款、银行卡、实名与供应商名称不读取。 */
export interface SettlementDetail {
  readonly totalDiamond: number | null
  readonly income: number | null
  readonly incentiveIncome: number | null
  readonly tax: number | null
  readonly taxIncome: number | null
  readonly invoiceMethod: InvoiceMethod
  readonly developerShare: number | null
  readonly exchangeRate: number | null
  readonly availableIncome: number | null
  readonly techServiceFee: number | null
  readonly adjustMoney: number | null
  readonly correctTaxIncome: number | null
  readonly failReason: string
}

/** 结算相关的账号状态，来自 users/me。 */
export interface SettlementAccount {
  /** 需要先同意开发者激励计划服务协议。 */
  readonly agreementRequired: boolean
  /** 在提现白名单中：不受最低结算额限制。 */
  readonly whitelisted: boolean
  readonly oversea: boolean
  /** 结算信息审核中或待更正时不能查看收益详情。 */
  readonly infoReview: 'reviewing' | 'needUpdate' | 'none'
}

/** 申诉原因：流水异常、卡号错误、开户银行修改。 */
export type AppealReason = 'abnormalFlow' | 'wrongCard' | 'bankChange'

export interface AppealInput {
  readonly reason: AppealReason
  readonly detail: string
}

/** 已上传到文件服务的发票。 */
export interface InvoiceFile {
  readonly name: string
  readonly url: string
  /** 上传时刻（秒），平台用来区分多张发票。 */
  readonly uploadedAt: number
}
