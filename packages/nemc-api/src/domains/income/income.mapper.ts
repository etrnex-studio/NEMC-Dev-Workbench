import { asArray, asRecord, readFlag, readNumber, readString, type Page } from '../../mapping/read'
import type {
  AdvIncomeRow,
  AppealReason,
  IncomeInstructions,
  IncomeItemRow,
  IncomeListQuery,
  IncomeListSort,
  IncomeOrder,
  IncomeOrderEvent,
  IncomeOrders,
  IncomeOrdersQuery,
  InvoiceFile,
  SettlementAccount
} from './income.types'

type Query = Record<string, string | number | boolean | undefined>

/** 金额与数量：空字符串、null、false 与非数字一律视为缺失。 */
export function readAmount(value: unknown): number | null {
  const n = readNumber(value, Number.NaN)
  return Number.isNaN(n) ? null : n
}

/** 小于这个值的数字时间戳按秒处理：毫秒值在 1973 年以前，不可能是订单时间。 */
const SECONDS_BELOW = 1e11

const toMs = (n: number): number => (n < SECONDS_BELOW ? n * 1000 : n)

/** 数字串：8 位按 YYYYMMDD 本地日期，其余按时间戳。 */
function fromDigits(text: string): number {
  if (text.length !== 8) return toMs(Number(text))
  return new Date(
    Number(text.slice(0, 4)),
    Number(text.slice(4, 6)) - 1,
    Number(text.slice(6))
  ).getTime()
}

/**
 * create_time、ship_time：网页端直接交给 new Date()，但只显示 ship_time，create_time 只用来排序，
 * 所以 create_time 的单位无从核对；数字时间戳兼容秒与毫秒，字符串按日期文本。
 */
export function readDateValue(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? toMs(value) : null
  if (typeof value !== 'string' || value.trim() === '') return null
  const text = value.trim()
  const ms = /^\d+$/.test(text) ? fromDigits(text) : Date.parse(text)
  return Number.isNaN(ms) ? null : ms
}

const SORT_FIELDS: Readonly<Record<IncomeListSort, string>> = {
  itemId: 'item_id',
  itemName: 'item_name',
  createdAt: 'create_time',
  startedAt: 'adv_start_time',
  month: 'data_month',
  watchTimes: 'month_watch_times',
  downloadTimes: 'month_down_times',
  cpmValue: 'month_cpm_value',
  income: 'month_income'
}

const nonEmpty = (value: string | undefined): string | undefined =>
  value && value.trim() !== '' ? value.trim() : undefined

/** 收益查看列表的查询参数（BaseTable）：空值不发送。 */
export function toListParams(query: IncomeListQuery): Query {
  return {
    start: query.start,
    span: query.span,
    sort: query.sort ? SORT_FIELDS[query.sort] : undefined,
    order: query.sort ? query.order : undefined,
    item_id: nonEmpty(query.itemId),
    item_name: nonEmpty(query.itemName),
    fuzzy_key: nonEmpty(query.keyword)
  }
}

function toItemRow(raw: unknown): IncomeItemRow {
  const r = asRecord(raw)
  return {
    itemId: readString(r['item_id']),
    itemName: readString(r['item_name']),
    createdAt: readDateValue(r['create_time'])
  }
}

/** 模组列表取 data.item，联机大厅取 data.items。 */
export function toItemPage(data: unknown, field: 'item' | 'items'): Page<IncomeItemRow> {
  const d = asRecord(data)
  return { items: asArray(d[field]).map(toItemRow), total: readNumber(d['count']) }
}

// 网页端把 0 显示为“暂未计算收益”
const uncalculated = (value: unknown): number | null => {
  const n = readAmount(value)
  return n === 0 ? null : n
}

function toAdvRow(raw: unknown): AdvIncomeRow {
  const r = asRecord(raw)
  const start = readAmount(r['adv_start_time'])
  return {
    itemId: readString(r['item_id']),
    itemName: readString(r['item_name']),
    startedAt: start === null ? null : start * 1000,
    month: readString(r['data_month']),
    watchTimes: readNumber(r['month_watch_times']),
    downloadTimes: readNumber(r['month_down_times']),
    cpmValue: uncalculated(r['month_cpm_value']),
    income: uncalculated(r['month_income'])
  }
}

export function toAdvPage(data: unknown): Page<AdvIncomeRow> {
  const d = asRecord(data)
  return { items: asArray(d['data']).map(toAdvRow), total: readNumber(d['count']) }
}

/** 起始日本地 0 点、结束日本地 0 点加一天减一毫秒，转成 ISO 8601。 */
export function toTimeRange(from: number, to: number): { begin_time: string; end_time: string } {
  return {
    begin_time: new Date(from).toISOString(),
    end_time: new Date(to + 86_400_000 - 1).toISOString()
  }
}

export function toOrdersParams(kind: 'pe' | 'lobby', query: IncomeOrdersQuery): Query {
  const base: Query = {
    ...toTimeRange(query.from, query.to),
    refund_status: query.refundStatus
  }
  if (kind !== 'lobby') return base
  return {
    ...base,
    app_orderid: nonEmpty(query.orderId),
    app_uid: nonEmpty(query.playerId),
    nickname: nonEmpty(query.nickname),
    product_name: nonEmpty(query.productName)
  }
}

function refundStateOf(text: string): IncomeOrder['refundState'] {
  if (text.includes('已退款')) return 'refunded'
  return text.includes('退款') ? 'refunding' : 'normal'
}

function toOrder(raw: unknown): IncomeOrder {
  const r = asRecord(raw)
  const refundStatus = readString(r['refund_status'])
  return {
    orderId: readString(r['app_orderid']),
    createdAt: readDateValue(r['create_time']),
    shippedAt: readDateValue(r['ship_time']),
    playerId: readString(r['app_uid']),
    priceType: readString(r['price_type']),
    price: readAmount(r['price']),
    discount: readString(r['discount']),
    purchaseLimit: readAmount(r['purchase_limit']),
    shareRate: readString(r['share_rate']),
    amount: readNumber(r['point']),
    currency: readString(r['point_type']).includes('钻石') ? 'diamond' : 'emerald',
    refundStatus,
    refundState: refundStateOf(refundStatus),
    shareAmount: readAmount(r['share_diamonds']),
    productName: readString(r['product_name'])
  }
}

export function toOrders(data: unknown): IncomeOrders {
  const d = asRecord(data)
  return {
    orders: asArray(d['orders']).map(toOrder),
    total: readNumber(d['count']),
    totalDiamonds: readNumber(d['total_diamonds']),
    totalPoints: readNumber(d['total_points'])
  }
}

export function toOrderEvents(data: unknown): IncomeOrderEvent[] {
  return asArray(asRecord(data)['data']).map((raw) => {
    const r = asRecord(raw)
    const seconds = readAmount(r['time'])
    return { name: readString(r['event_name']), at: seconds ? seconds * 1000 : null }
  })
}

/** personal_income_tax_desc 是 JSON 字符串，取其中的 desc。 */
function taxDescription(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') return ''
  try {
    return readString(asRecord(JSON.parse(value))['desc'])
  } catch {
    return ''
  }
}

export function toInstructions(setting: unknown): IncomeInstructions {
  const s = asRecord(setting)
  return {
    settlementHtml: taxDescription(s['personal_income_tax_desc']),
    ordersHtml: readString(s['order_introduction'])
  }
}

/** game_usage_setting.month_usage_cost 为 "1" 时显示网络服预估用量成本。 */
export const toUsageCostVisible = (setting: unknown): boolean =>
  Math.trunc(readNumber(asRecord(setting)['month_usage_cost'])) !== 0

const INFO_REVIEW: Readonly<Record<string, SettlementAccount['infoReview']>> = {
  income_info_reviewing: 'reviewing',
  need_update_income_info: 'needUpdate'
}

/** 只读取与结算按钮有关的标记；users/me 中的人身与收款信息不读取。 */
export function toSettlementAccount(me: unknown): SettlementAccount {
  const m = asRecord(me)
  return {
    agreementRequired: readFlag(asRecord(m['agreement'])['bonus_agreement']),
    whitelisted: readFlag(m['urs_in_income_white_list']),
    oversea: readFlag(m['is_oversea']),
    infoReview: INFO_REVIEW[readString(m['income_info_review'])] ?? 'none'
  }
}

const APPEAL_REASONS: Readonly<Record<AppealReason, string>> = {
  abnormalFlow: '流水异常',
  wrongCard: '卡号错误',
  bankChange: '开户银行修改'
}

export const toAppealBody = (reason: AppealReason, detail: string) => ({
  reason: APPEAL_REASONS[reason],
  detail
})

/** 需要发票时才带 invoice 字段。 */
export function toApplyBody(id: string, invoices: readonly InvoiceFile[]) {
  const body = { income_id: [id] }
  if (invoices.length === 0) return body
  return {
    ...body,
    invoice: invoices.map((f) => ({ name: f.name, url: f.url, _t: f.uploadedAt }))
  }
}
