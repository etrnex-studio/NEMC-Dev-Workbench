import { mapOk, type Result } from '@workbench/shared'
import {
  getAdvIncomesList,
  getCommonConfig,
  getGoodsSummary,
  getIncomes,
  getIncomesDetail,
  getIncomesList,
  getLobbyIncomesList,
  getOrderDetail,
  getTableList,
  getUserInfo,
  putIncomesAppeal,
  putIncomesApply,
  putIncomesExpress
} from '../../endpoints/endpoints.gen'
import { asRecord, type Page } from '../../mapping/read'
import type { DownloadedFile, Transport } from '../../transport/transport'
import {
  toAdvPage,
  toAppealBody,
  toApplyBody,
  toInstructions,
  toItemPage,
  toListParams,
  toOrderEvents,
  toOrders,
  toOrdersParams,
  toSettlementAccount,
  toTimeRange,
  toUsageCostVisible
} from './income.mapper'
import type {
  AdvIncomeRow,
  AppealInput,
  IncomeInstructions,
  IncomeItemRow,
  IncomeListQuery,
  IncomeOrderEvent,
  IncomeOrders,
  IncomeOrdersQuery,
  IncomeTarget,
  InvoiceFile,
  SettlementAccount,
  SettlementDetail,
  SettlementMonth,
  SettlementQuery
} from './income.types'
import { toSettlementDetail, toSettlementPage } from './settlement.mapper'

/** 收益统计导出固定每页 15 条，与网页端一致。 */
const EXPORT_SPAN = 15

/** 收益管理：收益查看、收益统计、订单详情与收益结算。 */
export interface IncomeService {
  /** 手机版模组（固定 is_third_party=false）。 */
  items(query: IncomeListQuery): Promise<Result<Page<IncomeItemRow>>>
  lobbyItems(query: IncomeListQuery): Promise<Result<Page<IncomeItemRow>>>
  advIncomes(query: IncomeListQuery): Promise<Result<Page<AdvIncomeRow>>>
  /** 一次取回查询区间内的全部订单。 */
  orders(target: IncomeTarget, query: IncomeOrdersQuery): Promise<Result<IncomeOrders>>
  /** 导出不带订单状态与联机大厅筛选，start 为当前页偏移。 */
  exportOrders(
    target: IncomeTarget,
    range: { from: number; to: number; start: number }
  ): Promise<Result<DownloadedFile>>
  orderEvents(itemId: string, orderId: string): Promise<Result<IncomeOrderEvent[]>>
  instructions(): Promise<Result<IncomeInstructions>>
  usageCostVisible(): Promise<Result<boolean>>
  account(): Promise<Result<SettlementAccount>>
  settlements(query: SettlementQuery): Promise<Result<Page<SettlementMonth>>>
  settlementDetail(id: string): Promise<Result<SettlementDetail>>
  apply(id: string, invoices: readonly InvoiceFile[]): Promise<Result<null>>
  submitExpress(id: string, expressId: string): Promise<Result<null>>
  appeal(id: string, input: AppealInput): Promise<Result<null>>
}

const map = <T, U>(result: Result<T>, fn: (value: T) => U): Result<U> => mapOk(result, (v) => fn(v))

const setting = (data: unknown): unknown => asRecord(data)['setting']

function ordersPath(target: IncomeTarget): string {
  return target.kind === 'lobby'
    ? getLobbyIncomesList.path('lobby_incomes', target.itemId)
    : getIncomesList.path('pe', target.itemId)
}

type Query = Record<string, string | number | boolean | undefined>
type Reads = Omit<IncomeService, 'apply' | 'submitExpress' | 'appeal'>

function createReads(transport: Transport): Reads {
  const get = (path: string, query?: Query) => transport.request({ method: 'GET', path, query })
  return {
    items: async (q) =>
      map(await get(getTableList.path('pe'), { ...toListParams(q), is_third_party: false }), (d) =>
        toItemPage(d, 'item')
      ),
    lobbyItems: async (q) =>
      map(await get(getGoodsSummary.path('pe'), toListParams(q)), (d) => toItemPage(d, 'items')),
    advIncomes: async (q) => map(await get(getAdvIncomesList.path(), toListParams(q)), toAdvPage),
    orders: async (target, q) =>
      map(await get(ordersPath(target), toOrdersParams(target.kind, q)), toOrders),
    exportOrders: (target, { from, to, start }) =>
      transport.download({
        path: ordersPath(target),
        query: { ...toTimeRange(from, to), start, span: EXPORT_SPAN, export: true }
      }),
    orderEvents: async (itemId, orderId) =>
      map(await get(getOrderDetail.path('lobby_incomes', itemId, orderId)), toOrderEvents),
    instructions: async () =>
      map(await get(getCommonConfig.path('income_instruction')), (d) => toInstructions(setting(d))),
    usageCostVisible: async () =>
      map(await get(getCommonConfig.path('game_usage_setting')), (d) =>
        toUsageCostVisible(setting(d))
      ),
    account: async () => map(await get(getUserInfo.path()), toSettlementAccount),
    settlements: async ({ start, span, order }) =>
      map(
        await get(getIncomes.path(), { platform: 'all', start, span, sort: 'data_month', order }),
        toSettlementPage
      ),
    settlementDetail: async (id) => map(await get(getIncomesDetail.path(id)), toSettlementDetail)
  }
}

export function createIncomeService(transport: Transport): IncomeService {
  const put = async (path: string, body: unknown): Promise<Result<null>> =>
    map(await transport.request({ method: 'PUT', path, body }), () => null)
  return {
    ...createReads(transport),
    apply: (id, invoices) => put(putIncomesApply.path(), toApplyBody(id, invoices)),
    submitExpress: (id, expressId) => put(putIncomesExpress.path(id), { express_id: expressId }),
    appeal: (id, input) => put(putIncomesAppeal.path(id), toAppealBody(input.reason, input.detail))
  }
}
