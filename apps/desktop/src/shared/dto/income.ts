/** 收益管理的视图模型；语义类型复用 nemc-api，只做 import type。 */
import type {
  AdvIncomeRow,
  AppealReason,
  IncomeItemRow,
  IncomeListSort,
  IncomeOrder,
  IncomeOrderEvent,
  IncomeOrders,
  IncomeSortOrder,
  IncomeTargetKind,
  Page,
  RefundFilter,
  SettlementAccount,
  SettlementCell,
  SettlementDetail,
  SettlementMonth,
  SettlementStatus
} from '@workbench/nemc-api'

export type {
  AdvIncomeRow,
  AppealReason,
  IncomeItemRow,
  IncomeListSort,
  IncomeOrder,
  IncomeOrderEvent,
  IncomeOrders,
  IncomeSortOrder,
  IncomeTargetKind,
  Page,
  RefundFilter,
  SettlementAccount,
  SettlementCell,
  SettlementDetail,
  SettlementMonth,
  SettlementStatus
}

/** 是否登录、是否演示账号。 */
export interface IncomeSession {
  readonly signedIn: boolean
  readonly demo: boolean
}

/** 收益查看列表的请求：服务端分页、排序与搜索。 */
export interface IncomeListRequest {
  readonly start: number
  readonly span: number
  readonly sort?: IncomeListSort
  readonly order?: IncomeSortOrder
  readonly itemId?: string
  readonly itemName?: string
  /** 联机大厅的“ID/名称”。 */
  readonly keyword?: string
}

/** 收益统计的请求：起止为本地 0 点的毫秒值。 */
export interface IncomeOrdersRequest {
  readonly kind: IncomeTargetKind
  readonly itemId: string
  readonly from: number
  readonly to: number
  readonly refundStatus?: RefundFilter
  readonly orderId?: string
  readonly playerId?: string
  readonly nickname?: string
  readonly productName?: string
}

export interface IncomeExportRequest {
  readonly kind: IncomeTargetKind
  readonly itemId: string
  readonly from: number
  readonly to: number
  /** 当前页偏移。 */
  readonly start: number
}

/** 收益结算页的账号标记与列开关。 */
export interface SettlementContext {
  readonly account: SettlementAccount
  readonly usageCostVisible: boolean
}

/** 发票只在主进程读取与上传，界面只拿到引用。 */
export interface InvoiceUploadRef {
  readonly uploadId: string
  readonly fileName: string
  readonly size: number
}

export interface SettlementApplyRequest {
  readonly id: string
  readonly invoiceIds: readonly string[]
}

export interface IncomeAppealRequest {
  readonly id: string
  readonly reason: AppealReason
  readonly detail: string
}
