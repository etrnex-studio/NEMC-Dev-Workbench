/** 收益管理的 IPC 调用；视图不直接调用 invoke。 */
import type {
  IncomeAppealRequest,
  IncomeExportRequest,
  IncomeListRequest,
  IncomeOrdersRequest,
  IncomeSortOrder,
  SettlementApplyRequest
} from '../../../../shared/dto/income'
import { invoke } from '../../ipc/invoke'

// 激励计划协议与推广位协议共用平台的协议接口，只是 type 不同
const BONUS_AGREEMENT = 'bonus_agreement'

export const incomeApi = {
  session: () => invoke('income:session', null),
  items: (kind: 'pe' | 'lobby', query: IncomeListRequest) =>
    invoke('income:items', { ...query, kind }),
  adv: (query: IncomeListRequest) => invoke('income:adv', query),
  orders: (request: IncomeOrdersRequest) => invoke('income:orders', request),
  exportOrders: (request: IncomeExportRequest) => invoke('income:export-orders', request),
  orderEvents: (itemId: string, orderId: string) =>
    invoke('income:order-events', { itemId, orderId }),
  settlementContext: () => invoke('income:settlement-context', null),
  settlements: (start: number, span: number, order: IncomeSortOrder) =>
    invoke('income:settlements', { start, span, order }),
  settlementDetail: (id: string) => invoke('income:settlement-detail', { id }),
  uploadInvoice: () => invoke('income:upload-invoice', null),
  apply: (request: SettlementApplyRequest) => invoke('income:apply', request),
  express: (id: string, expressId: string) => invoke('income:express', { id, expressId }),
  appeal: (request: IncomeAppealRequest) => invoke('income:appeal', request),
  agreement: () => invoke('agreements:get', { type: BONUS_AGREEMENT }),
  answerAgreement: (agree: boolean) => invoke('agreements:answer', { type: BONUS_AGREEMENT, agree })
}
