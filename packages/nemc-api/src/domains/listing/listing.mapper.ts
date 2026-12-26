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
  ItemPrice,
  ListingAccount,
  ListingFilterStatus,
  ListingPriceType,
  ListingQuery,
  ListingRow,
  ListingSortKey,
  ListingStatus,
  LobbyConfig,
  MaintainItem,
  PerfExemptState,
  PriceSetting,
  ReviewFeedback,
  SubmissionQuotaItem
} from './listing.types'

const STATUS: Readonly<Record<string, ListingStatus>> = {
  online: 'online',
  accept: 'accepted',
  reject: 'rejected',
  reviewing: 'reviewing',
  preparing: 'preparing',
  init: 'draft',
  appoint_online: 'scheduled',
  self_test: 'selfTest',
  self_test_prepare: 'selfTestPreparing',
  online_preparing: 'onlinePreparing'
}

const FILTER_CODES: Readonly<Record<ListingFilterStatus, string>> = {
  online: 'online',
  accepted: 'accept',
  rejected: 'reject',
  reviewing: 'reviewing',
  preparing: 'preparing',
  draft: 'init',
  scheduled: 'appoint_online'
}

const PRICE: Readonly<Record<string, ListingPriceType>> = {
  diamond: 'diamond',
  point: 'point',
  free: 'free',
  nosale: 'nosale',
  gift: 'gift',
  unrestricted_diamond: 'customDiamond'
}

export const PRICE_CODES: Readonly<Record<ListingPriceType, string>> = {
  diamond: 'diamond',
  point: 'point',
  free: 'free',
  nosale: 'nosale',
  gift: 'gift',
  customDiamond: 'unrestricted_diamond',
  unknown: ''
}

const SORT_PROPS: Readonly<Record<ListingSortKey, string>> = {
  name: 'item_name',
  type: 'pri_type',
  ratingLevel: 'rating_level',
  createdAt: 'create_time',
  submittedAt: 'apply_review_time',
  status: 'status'
}

const PERF_EXEMPT: Readonly<Record<string, PerfExemptState>> = {
  exempt_submitted: 'submitted',
  exempt_accept: 'accepted'
}

export const toStatus = (value: unknown): ListingStatus => STATUS[readString(value)] ?? 'unknown'
const toPriceType = (value: unknown): ListingPriceType => PRICE[readString(value)] ?? 'unknown'

/** 网页端直接 new Date(值) 解析时间字段；无法解析时为 null。 */
export function readTime(value: unknown): number | null {
  if ((typeof value !== 'string' && typeof value !== 'number') || value === '') return null
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? null : time
}

// 网页端按 JS 真值判断这些计数类字段
const nonZero = (value: unknown): boolean => value === true || readNumber(value) !== 0

const strings = (value: unknown): string[] => asArray(value).map((v) => readString(v))

function lobbyConfig(raw: Raw): LobbyConfig | null {
  const log = asArray(raw['lobby_config_op_log'])
  if (log.length === 0) return null
  const first = asRecord(log[0])
  return {
    selfTest: readString(first['self_test_config']),
    obt: readString(first['obt_config']),
    note: readString(first['config_note'])
  }
}

function demoOf(raw: Raw): ListingRow['demo'] {
  const demo = asRecord(raw['demo_info'])
  const id = readString(demo['demo_id'])
  return id ? { id, name: readString(demo['demo_name']) } : null
}

function basics(raw: Raw) {
  return {
    id: readString(raw['item_id']),
    name: readString(raw['item_name']),
    type: readNumber(raw['pri_type']),
    ratingLevel: readString(raw['rating_level']),
    createdAt: readTime(raw['create_time']),
    submittedAt: readTime(raw['apply_review_time']),
    onlineAt: readTime(raw['online_time']),
    status: toStatus(raw['status']),
    syncPc: readFlag(raw['sync_pc_flag']),
    priceType: toPriceType(raw['price_type']),
    priceRank: readNumber(raw['price_rank'], -100),
    earlyAccess: nonZero(raw['is_ea']),
    demo: demoOf(raw),
    scheduledAt: readTime(raw['appoint_online_time'])
  }
}

function offline(raw: Raw) {
  return {
    weakOffline: readFlag(raw['weak_offline']),
    pcWeakOffline: readFlag(asRecord(raw['sync_item_info'])['weak_offline']),
    platformOffline: readFlag(raw['ori_weak_offline']),
    platformOfflineReasonHtml: readString(raw['ori_weak_offline_reason']),
    relatedItemId: readString(raw['relate_item_id']),
    relatedPendingOffline: raw['relate_item_weak_offline'] === false
  }
}

function operations(raw: Raw) {
  const perf = asRecord(raw['perf_data'])
  const sortKeys = asRecord(raw['lobby_sort_key'])
  return {
    canCreatePcSync: readFlag(raw['can_synchronize_pc']),
    canUpdatePc: readFlag(raw['can_update_pc']),
    suitsPc: readFlag(raw['is_suitable_pc']),
    queuePosition: readNumber(raw['queue_position']),
    urgent: nonZero(raw['urgent_status']),
    perfExemptState: PERF_EXEMPT[readString(raw['exempt_perf_review_state'])] ?? 'none',
    perfExemptUsed: readNumber(raw['exempt_perf_review_num']),
    perfServiceAvailable: readFlag(raw['performance_service_available']),
    perfServiceStatus: readNumber(raw['performance_service_status'], 1) || 1,
    memoryWarning: readFlag(perf['mem_warning']),
    memorySize: readNumber(perf['mem_size']),
    lobbyConfig: lobbyConfig(raw),
    lobbySortKeys: { selfTest: strings(sortKeys['self_test']), obt: strings(sortKeys['obt']) }
  }
}

export function toRow(value: unknown): ListingRow {
  const raw = asRecord(value)
  return { ...basics(raw), ...offline(raw), ...operations(raw) }
}

export function toRowsPage(data: unknown): Page<ListingRow> {
  const d = asRecord(data)
  return { items: asArray(d['item']).map(toRow), total: readNumber(d['count']) }
}

const joined = (values: readonly (string | number)[]): string | undefined =>
  values.length > 0 ? values.join('__') : undefined

/** 多选值用 __ 连接；空值不发送，false 保留（components.md §4.2）。 */
export function toListParams(query: ListingQuery): Record<string, string | number | undefined> {
  return {
    start: query.start,
    span: query.span,
    fuzzy_key: query.keyword.trim() || undefined,
    status: joined(query.statuses.map((s) => FILTER_CODES[s])),
    pri_type: joined(query.types),
    pe_is_add_play_plan: query.playPlan === null ? undefined : String(query.playPlan),
    sort: query.sort ? SORT_PROPS[query.sort.key] : undefined,
    order: query.sort ? query.sort.order.toUpperCase() : undefined
  }
}

export function toAccount(data: unknown): ListingAccount {
  const d = asRecord(data)
  return {
    official: readFlag(d['official']),
    canSyncPc: readFlag(d['can_sync_pc']),
    weakOfflineRemain: readNumber(d['exempt_review_weak_offline_remain']),
    perfExemptMonthly: readNumber(d['can_exempt_perf_review_month_num']),
    canViewData: readFlag(d['can_us_rank']),
    repeatReviewCheck: readFlag(d['unlimit_review_limit']),
    urgentRemain: readNumber(d['remain_urgent_count']),
    prerequisiteSwitch: readFlag(d['prerequisite_switch']),
    usePriceRank: readFlag(d['use_price_rank']),
    maintainRedDot: readFlag(d['maintain_items_red_dot']),
    canSetConflictNotify: readFlag(d['can_set_conflict_notify']),
    perfServiceRemain: readNumber(d['performance_service_times']),
    individual: readString(d['type']) === 'other_individual',
    channelPrice: readFlag(d['can_office_channel']),
    canSetOfficialItem: readFlag(d['can_set_official_item']),
    canSetDlc: readFlag(d['can_set_dlc'])
  }
}

export function toFeedback(data: unknown): ReviewFeedback {
  const d = asRecord(data)
  const rich = readString(d['rich_feedback'])
  const plain = readString(d['feedback'])
  return {
    html: plain || rich,
    rich: rich !== '',
    packErrorCode: readNumber(d['pack_error_code'])
  }
}

export function toMaintainItems(data: unknown): MaintainItem[] {
  return asArray(asRecord(data)['items']).map((value) => {
    const d = asRecord(value)
    return {
      id: readString(d['item_id']),
      name: readString(d['item_name']),
      updatedAt: readString(d['update_dt']),
      feedbackCount: readNumber(d['feedback_cnt'])
    }
  })
}

const QUOTA_POOLS: Readonly<Record<string, string>> = {
  skin: 'skin',
  non_skin: 'nonSkin'
}

export function toSubmissionQuotas(data: unknown): SubmissionQuotaItem[] {
  const out: SubmissionQuotaItem[] = []
  const seen = new Set<string>()
  for (const value of asArray(asRecord(data)['quota_list'])) {
    const d = asRecord(value)
    const rawPool = readString(d['pool']).trim()
    const limit = readNumber(d['limit'], Number.NaN)
    if (!rawPool || !Number.isFinite(limit) || limit < 0) continue
    const platform = readString(d['platform']).trim()
    const pool = QUOTA_POOLS[rawPool] ?? rawPool
    const key = `${platform}:${pool}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ platform, pool, used: Math.max(0, readNumber(d['used'])), limit })
  }
  return out
}

function parseJsonArray(text: unknown): readonly unknown[] {
  if (typeof text !== 'string' || !text.trim()) return asArray(text)
  try {
    return asArray(JSON.parse(text) as unknown)
  } catch {
    // 配置写错时按没有档位处理，界面退回旧版改价
    return []
  }
}

/** item_price_setting：档位是 JSON 字符串，元素含 price、can_use_discount、min_discount。 */
export function toPriceSetting(setting: Raw): PriceSetting {
  return {
    rankSwitch: readString(setting['new_price_rank_switch']) === '1',
    ranks: parseJsonArray(setting['item_price_rank']).map((value) => {
      const d = asRecord(value)
      return {
        price: readNumber(d['price']),
        canDiscount: readFlag(d['can_use_discount']),
        minDiscount: readNumber(d['min_discount'])
      }
    }),
    adjustTipHtml: readString(setting['adjust_price_tip'])
  }
}

export function toItemPrice(raw: Raw): ItemPrice {
  return {
    priceType: toPriceType(raw['price_type']),
    price: readNumber(raw['price']),
    priceRank: readNumber(raw['price_rank'], -100),
    channelPrice: readNumber(raw['other_channel_price']),
    channelPriceRank: readNumber(raw['channel_price_rank'], -100)
  }
}
