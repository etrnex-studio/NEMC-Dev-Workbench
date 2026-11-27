/** 收益管理的 IPC 契约与通道白名单。 */
import type {
  AdvIncomeRow,
  IncomeAppealRequest,
  IncomeExportRequest,
  IncomeItemRow,
  IncomeListRequest,
  IncomeOrderEvent,
  IncomeOrders,
  IncomeOrdersRequest,
  IncomeSession,
  IncomeSortOrder,
  InvoiceUploadRef,
  Page,
  SettlementApplyRequest,
  SettlementContext,
  SettlementDetail,
  SettlementMonth
} from '../../dto/income'

export interface IncomeContract {
  'income:session': { request: null; response: IncomeSession }
  'income:items': {
    request: IncomeListRequest & { kind: 'pe' | 'lobby' }
    response: Page<IncomeItemRow>
  }
  'income:adv': { request: IncomeListRequest; response: Page<AdvIncomeRow> }
  'income:orders': { request: IncomeOrdersRequest; response: IncomeOrders }
  'income:export-orders': { request: IncomeExportRequest; response: { path: string } }
  'income:order-events': {
    request: { itemId: string; orderId: string }
    response: IncomeOrderEvent[]
  }
  'income:settlement-context': { request: null; response: SettlementContext }
  'income:settlements': {
    request: { start: number; span: number; order: IncomeSortOrder }
    response: Page<SettlementMonth>
  }
  'income:settlement-detail': { request: { id: string }; response: SettlementDetail }
  'income:upload-invoice': { request: null; response: InvoiceUploadRef }
  'income:apply': { request: SettlementApplyRequest; response: null }
  'income:express': { request: { id: string; expressId: string }; response: null }
  'income:appeal': { request: IncomeAppealRequest; response: null }
}

export const INCOME_CHANNELS = [
  'income:session',
  'income:items',
  'income:adv',
  'income:orders',
  'income:export-orders',
  'income:order-events',
  'income:settlement-context',
  'income:settlements',
  'income:settlement-detail',
  'income:upload-invoice',
  'income:apply',
  'income:express',
  'income:appeal'
] as const satisfies readonly (keyof IncomeContract)[]
