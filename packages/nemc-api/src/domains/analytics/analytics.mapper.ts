import {
  asArray,
  asRecord,
  readFlag,
  readNumber,
  readString,
  type Page,
  type Raw
} from '../../mapping/read'
import type {
  AnalyticsDateRange,
  AnalyticsDayRow,
  AnalyticsDaySum,
  AnalyticsItemDayRow,
  AnalyticsItemMetric,
  AnalyticsItemRef,
  AnalyticsMetric,
  AnalyticsMetricValues,
  AnalyticsMonthRow,
  AnalyticsPerfRow,
  AnalyticsPickQuery,
  AnalyticsRefundRow,
  AnalyticsTab,
  AnalyticsVisibility
} from './analytics.types'

type Query = Record<string, string | number | boolean | undefined>

/** 日明细字段；每日汇总读 total_ 加小写字段名。 */
const METRIC_FIELDS: Readonly<Record<AnalyticsMetric, string>> = {
  buys: 'cnt_buy',
  downloads: 'download_num',
  diamonds: 'diamond',
  points: 'points',
  dau: 'DAU',
  refundRate: 'refund_rate',
  playtime: 'avg_playtime',
  follows: 'focus_cnt',
  shows: 'cnt_show',
  fans: 'cnt_role',
  wishlistAdds: 'wishlist_adds_uv',
  wishlistRemoves: 'wishlist_removes_uv',
  wishlistPurchases: 'wishlist_purchases',
  wishlistGifts: 'wishlist_gifts'
}

const METRICS = Object.keys(METRIC_FIELDS) as AnalyticsMetric[]

const PASS_FIELDS: Readonly<Record<AnalyticsItemMetric, string>> = {
  buys: 'pass_buy_cnt_ratio',
  dau: 'role_play_ratio',
  follows: 'pass_focus_cnt_ratio',
  playtime: 'pass_avg_role_time_ratio',
  diamonds: 'pass_pay_diamond_ratio'
}

const PEER_FIELDS: Readonly<Record<AnalyticsItemMetric, string>> = {
  buys: 'avg_first_type_buy',
  dau: 'avg_first_type_role_play',
  follows: 'avg_first_type_focus',
  playtime: 'first_type_avg_role_time',
  diamonds: 'avg_first_type_diamond'
}

/** 接口路径中的 {w} 段（docs/internal/platform/features/data-income.md §3.1）。 */
export function tabSegment(tab: AnalyticsTab): string {
  if (tab === 'adv') return '/adv/'
  return tab === 'lobby' ? '/goods/' : '/'
}

/** YYYY-MM-DD → YYYYMMDD。 */
export const toDateId = (date: string): string => date.replace(/-/g, '')

/** YYYYMMDD → YYYY-MM-DD；其他格式原样返回。 */
export function fromDateId(value: unknown): string {
  const s = readString(value)
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : s
}

const scope = (tab: AnalyticsTab) => ({
  platform: 'pe',
  category: tab === 'dape' ? 'pe_multi' : 'pe'
})

const rangeQuery = (range: AnalyticsDateRange) => ({
  start_date: toDateId(range.from),
  end_date: toDateId(range.to)
})

/** 日明细一次取全量（网页端也另发一次全量请求取总数并画图）。 */
export function toDayParams(tab: AnalyticsTab, range: AnalyticsDateRange, ids: readonly string[]) {
  return {
    ...scope(tab),
    ...rangeQuery(range),
    item_list_str: ids.join(','),
    sort: 'dateid',
    order: 'ASC',
    start: 0,
    span: 999_999_999,
    is_need_us_rank_data: tab === 'pe' ? true : undefined,
    mc_type: tab === 'lobby' ? '1' : undefined
  } satisfies Query
}

/** 区间的天数（两端都计入）；日期不合法时按 10 天。 */
function daySpan({ from, to }: AnalyticsDateRange): number {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1
  return Number.isFinite(days) && days > 0 ? Math.min(days, 366) : 10
}

/**
 * 开发者账号粉丝数，每天一行；网页端只带这四个参数。网页端固定 span=10 再分页，
 * 但总数只算本页，翻不到后面的日期，所以工作台一次取整个区间。
 */
export const toFansParams = (range: AnalyticsDateRange) =>
  ({ start: 0, span: daySpan(range), ...rangeQuery(range) }) satisfies Query

export function toDaySumParams(tab: AnalyticsTab, range: AnalyticsDateRange) {
  const mcType = tab === 'lobby' ? '1' : tab === 'dape' ? '0' : undefined
  return {
    ...scope(tab),
    ...rangeQuery(range),
    sort: 'dateid',
    order: 'ASC',
    mc_type: mcType
  } satisfies Query
}

export function toTopParams(tab: AnalyticsTab, metric: AnalyticsMetric, date: string) {
  return {
    ...scope(tab),
    dateid: toDateId(date),
    sort: METRIC_FIELDS[metric],
    span: 10,
    mc_type: tab === 'lobby' ? '1' : undefined
  } satisfies Query
}

/** 数据汇总：路径固定，参数照网页端（day_dateid 写死）。 */
export const toSummaryParams = (range: AnalyticsDateRange) =>
  ({
    ...scope('pe'),
    ...rangeQuery(range),
    day_dateid: '20240701',
    day_sort: 'cnt_buy',
    day_span: 100_000,
    start: 0,
    span: 99_999,
    export: false
  }) satisfies Query

export function toMonthParams(tab: AnalyticsTab, range: AnalyticsDateRange, date: string) {
  return {
    ...scope(tab),
    ...rangeQuery(range),
    sort: 'monthid',
    order: 'DESC',
    start: 0,
    span: 9_999_999,
    day_sort: tab === 'adv' ? 'cnt_show' : 'cnt_buy',
    day_span: 100_000,
    day_dateid: toDateId(date),
    mc_type: tab === 'lobby' ? '1' : undefined
  } satisfies Query
}

export const toRefundParams = (range: AnalyticsDateRange, ids: readonly string[]) =>
  ({
    ...scope('pe'),
    ...rangeQuery(range),
    item_list_str: ids.join(','),
    sort: 'dateid',
    order: 'ASC',
    start: 0,
    span: 9_999_999
  }) satisfies Query

/** 性能分析的日期参数是 YYYY-MM-DD，与其他数据分析接口不同。 */
export const toPerfParams = (range: AnalyticsDateRange, ids: readonly string[]) =>
  ({
    ...scope('pe'),
    start_date: range.from,
    end_date: range.to,
    item_list_str: ids.join(','),
    sort: 'dateid',
    order: 'ASC',
    start: 0,
    span: 10
  }) satisfies Query

export const toItemDayParams = (itemId: string, range: AnalyticsDateRange) =>
  ({
    ...scope('pe'),
    ...rangeQuery(range),
    item_list_str: itemId,
    sort: 'dateid',
    order: 'ASC',
    start: 0,
    span: 99_999,
    is_need_us_rank_data: true
  }) satisfies Query

/** 对比项列表：广告计划的关键字参数名是 fuzzy_key，联机大厅不带 scene。 */
export function toPickParams(tab: AnalyticsTab, query: AnalyticsPickQuery) {
  const keyword = query.keyword.trim()
  const scene = query.scene && keyword === '' && tab !== 'lobby' ? 'data_analysis' : undefined
  return {
    start: query.start,
    span: query.span,
    ...(tab === 'adv' ? { fuzzy_key: keyword } : { item_name: keyword }),
    scene
  } satisfies Query
}

const rowsOf = (data: unknown): readonly Raw[] => asArray(asRecord(data)['data']).map(asRecord)

function metricValues(r: Raw, total = false): AnalyticsMetricValues {
  const read = (m: AnalyticsMetric): number => {
    const field = METRIC_FIELDS[m]
    if (total) return readNumber(r[`total_${field.toLowerCase()}`])
    // 数据汇总接口的日活字段是小写 dau
    return readNumber(m === 'dau' ? (r[field] ?? r['dau']) : r[field])
  }
  return Object.fromEntries(METRICS.map((m) => [m, read(m)])) as AnalyticsMetricValues
}

function toDayRow(r: Raw): AnalyticsDayRow {
  return {
    date: fromDateId(r['dateid']),
    itemId: readString(r['iid']),
    itemName: readString(r['res_name']),
    uploadTime: readString(r['upload_time']),
    advStart: readString(r['adv_start_time']),
    advEnd: readString(r['adv_end_time']),
    values: metricValues(r)
  }
}

/** iid 为 avg 的同类作品均值行只在单组件数据中使用，这里去掉。 */
export const toDayRows = (data: unknown): AnalyticsDayRow[] =>
  rowsOf(data)
    .filter((r) => r['iid'] !== 'avg')
    .map(toDayRow)

/** 开发者账号：只读 ID、昵称与粉丝数，通行证账号 developer_urs 不读取。 */
export const toFansRows = (data: unknown): AnalyticsDayRow[] =>
  rowsOf(data).map((r) => ({
    date: fromDateId(r['dateid']),
    itemId: readString(r['developer_id']),
    itemName: readString(r['developer_name']),
    uploadTime: '',
    advStart: '',
    advEnd: '',
    values: metricValues({ cnt_role: r['cnt_role'] })
  }))

export const toDaySums = (data: unknown): AnalyticsDaySum[] =>
  rowsOf(data).map((r) => ({ date: fromDateId(r['dateid']), values: metricValues(r, true) }))

/** Top10：模组与广告在 item_list，联机大厅在 goods_list。 */
export function toTopItems(data: unknown): AnalyticsItemRef[] {
  const d = asRecord(data)
  const list = asArray(d['item_list']).length > 0 ? d['item_list'] : d['goods_list']
  return asArray(list)
    .map(asRecord)
    .map((r) => ({ id: readString(r['iid']), name: readString(r['res_name']) }))
}

function toMonthRow(r: Raw): AnalyticsMonthRow {
  const n = (key: string): number => readNumber(r[key])
  return {
    month: fromDateId(r['monthid']),
    itemId: readString(r['iid']),
    itemName: readString(r['res_name']),
    uploadTime: readString(r['upload_time']),
    totalDiamonds: n('total_diamond'),
    sharableFlow: n('sharable_flow'),
    developerShare: n('developer_share'),
    downloads: n('download_num'),
    avgDau: n('avg_dau'),
    avgDayBuys: n('avg_day_buy'),
    mau: n('mau'),
    advStart: readString(r['adv_start_time']),
    advEnd: readString(r['adv_end_time']),
    buys: n('cnt_buy'),
    shows: n('cnt_show'),
    advCpm: n('adv_one_cpm'),
    advIncome: n('adv_item_income')
  }
}

export const toMonthRows = (data: unknown): AnalyticsMonthRow[] => rowsOf(data).map(toMonthRow)

export const toRefundRows = (data: unknown): AnalyticsRefundRow[] =>
  rowsOf(data).map((r) => ({
    date: fromDateId(r['dateid']),
    itemId: readString(r['iid']),
    itemName: readString(r['res_name']),
    uploadTime: readString(r['upload_time_first']),
    refunds: readNumber(r['cnt_iid_refund']),
    reason: readString(r['refund_reason']),
    reasonCount: readNumber(r['cnt_refund_reason']),
    reasonRate: readNumber(r['refund_reason_rate'])
  }))

export const toPerfRows = (data: unknown): AnalyticsPerfRow[] =>
  rowsOf(data).map((r) => ({
    itemId: readString(r['item_id']),
    itemName: readString(r['item_name']),
    date: readString(r['date']),
    fps: readNumber(r['fps']),
    avgTime: readNumber(r['avg_time']),
    count: readNumber(r['cnt']),
    module: readString(r['module']),
    funcName: readString(r['funcname']),
    loadTime: readNumber(r['forecast_loading_time']),
    forecastFps: readNumber(r['forecast_fps']),
    memory: readNumber(r['mem_pred']),
    own: readFlag(r['is_self_item'])
  }))

/** 缺失或非数字时为 null。 */
export const nullable = (value: unknown): number | null => {
  const n = readNumber(value, Number.NaN)
  return Number.isNaN(n) ? null : n
}

function pick(r: Raw, fields: Readonly<Record<AnalyticsItemMetric, string>>) {
  const keys = Object.keys(fields) as AnalyticsItemMetric[]
  return Object.fromEntries(keys.map((k) => [k, nullable(r[fields[k]])])) as Record<
    AnalyticsItemMetric,
    number | null
  >
}

/** 单组件数据：iid 为 avg 的行是同类作品均值。 */
export const toItemDayRows = (data: unknown): AnalyticsItemDayRow[] =>
  rowsOf(data).map((r) => ({
    ...toDayRow(r),
    rating: nullable(r['star_adjusted']),
    pass: pick(r, PASS_FIELDS),
    peer: pick(r, PEER_FIELDS)
  }))

/** 对比项列表：联机大厅商品的 goods_id、goods_name 映射成资源。 */
export function toPickPage(tab: AnalyticsTab, data: unknown): Page<AnalyticsItemRef> {
  const d = asRecord(data)
  const lobby = tab === 'lobby'
  const list = lobby ? d['goods'] : asArray(d['item']).length > 0 ? d['item'] : d['items']
  const items = asArray(list)
    .map(asRecord)
    .map((r) => ({
      id: readString(lobby ? r['goods_id'] : r['item_id']),
      name: readString(lobby ? r['goods_name'] : r['item_name'])
    }))
  return { items, total: readNumber(d['count']) }
}

export function toVisibility(data: unknown): AnalyticsVisibility {
  const show = asRecord(asRecord(data)['is_show'])
  return {
    dataAnalysis: readFlag(show['data_analysis_show']),
    square: readFlag(show['square_show'])
  }
}
