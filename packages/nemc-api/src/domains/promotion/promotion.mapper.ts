import {
  asArray,
  asRecord,
  readFlag,
  readNumber,
  readSeconds,
  readString,
  type Page,
  type Raw
} from '../../mapping/read'
import { POSITION_KEYS, PROMOTION_SLOTS } from './slots'
import type {
  AuctionHistoryRow,
  HotItemInput,
  InvoiceInput,
  PositionApplicationRow,
  PromotionApplication,
  PromotionApplicationInput,
  PromotionApplicationStatus,
  PromotionContentCategory,
  PromotionContentItem,
  PromotionPositionInfo,
  PromotionReport,
  EligibilityResult,
  IneligibleReasonKind,
  PositionText,
  PromotionDisplayStatus,
  PromotionSwitches,
  WeekEligibility
} from './promotion.types'

const STATUS: Readonly<Record<string, PromotionApplicationStatus>> = {
  init: 'init',
  reviewing_1: 'reviewingFirst',
  reviewing_2: 'reviewingSecond',
  reviewing: 'reviewing',
  accept: 'reviewing',
  payable: 'payable',
  auction_success: 'auctionSuccess',
  auction_fail: 'auctionFail',
  ready: 'ready',
  reject: 'rejected',
  pay_overtime: 'payOvertime',
  auto_offline: 'autoOffline',
  force_offline: 'forceOffline',
  cancel: 'cancelled',
  to_modify: 'toModify',
  unselected: 'unselected'
}

const nullableNumber = (value: unknown): number | null => {
  const n = readNumber(value, Number.NaN)
  return Number.isNaN(n) ? null : n
}

export function toSwitches(data: unknown): PromotionSwitches {
  const d = asRecord(data)
  const limit = asRecord(asRecord(d['user'])['limit'])
  return {
    pcAuction: readFlag(d['pc_auction']) || readFlag(d['pc']),
    peAuction: readFlag(d['pe_auction']) || readFlag(d['pe']),
    pcComponent: readFlag(d['pc_component']),
    pcHotItem: readFlag(d['pc_hot_item']),
    showDiamondContent: readFlag(d['show_diamond_content']),
    limits: {
      pcApply: readFlag(limit['pc_apply']),
      pcAuction: readFlag(limit['pc_auction']),
      peApply: readFlag(limit['pe_apply']),
      peAuction: readFlag(limit['pe_auction'])
    }
  }
}

export function toPositions(data: unknown): PromotionPositionInfo[] {
  return asArray(asRecord(data)['positions']).map((value) => {
    const p = asRecord(value)
    return {
      id: readString(p['id']),
      deposit: readNumber(p['deposit']),
      startingPrice: nullableNumber(p['starting_price']),
      endingPrice: nullableNumber(p['ending_price']),
      bidInstruction: readString(p['bid_instruction'])
    }
  })
}

const REASON_KINDS: Readonly<Record<string, IneligibleReasonKind>> = {
  开发者信用分不足: 'creditScore',
  开发者近3周内有申请过: 'recentApplication',
  开发者能力贡献等级不够: 'contribution'
}

// 开票状态为这段文案时，网页端显示为可点击的按钮
const CAN_APPLY_INVOICE = '申请发票'

/** permit / reason / recent_records 都以周一 0 点的秒级时间戳为键。 */
export function toEligibility(data: unknown): EligibilityResult {
  const d = asRecord(data)
  return {
    weeks: toWeeks(d),
    canPayDeposit: d['can_pay_deposit'] === undefined || readFlag(d['can_pay_deposit'])
  }
}

function toWeeks(d: Raw): WeekEligibility[] {
  const permit = asRecord(d['permit'])
  const reason = asRecord(d['reason'])
  const recent = asRecord(d['recent_records'])
  return Object.keys(permit)
    .map((key) => {
      const text = readString(reason[key])
      return {
        weekStart: Number(key) * 1000,
        permitted: readFlag(permit[key]),
        reason: text,
        reasonKind: REASON_KINDS[text] ?? 'other',
        recentlyApplied: readFlag(recent[key])
      }
    })
    .filter((w) => Number.isFinite(w.weekStart))
    .sort((a, b) => a.weekStart - b.weekStart)
}

export function toContentPage(
  data: unknown,
  category: PromotionContentCategory
): Page<PromotionContentItem> {
  const d = asRecord(data)
  return {
    total: readNumber(d['count']),
    items: asArray(d['item']).map((value) => {
      const i = asRecord(value)
      return {
        itemId: readString(i['item_id']),
        itemName: readString(i['item_name']),
        category,
        rejectReason: readString(i['reject_reason'])
      }
    })
  }
}

/** 推广周期的结束时间（毫秒）：近期推荐新服一个月，近期活动两周，其余一周。 */
function periodEnd(positionId: string, start: number): number {
  if (positionId === '12') {
    const d = new Date(start)
    return d.setMonth(d.getMonth() + 1) - 1000
  }
  return start + (positionId === '13' ? 1_209_599 : 604_799) * 1000
}

// 发烧平台只在周五至周日展示，列表从周五算起
const FANS_OFFSET_MS = 345_600_000

function toApplication(raw: Raw): PromotionApplication {
  const startAt = readSeconds(raw['start_time'])
  const positionId = readString(raw['position_id'])
  return {
    id: readString(raw['application_id']),
    appliedAt: readSeconds(raw['apply_time']),
    weekStart: startAt,
    startAt: startAt === null || positionId !== '14' ? startAt : startAt + FANS_OFFSET_MS,
    endAt: startAt === null ? null : periodEnd(positionId, startAt),
    slot: POSITION_KEYS[readString(raw['position_name'])] ?? 'unknown',
    positionId,
    status: STATUS[readString(raw['status'])] ?? 'unknown',
    itemName: readString(raw['item_name']),
    itemId: readString(raw['item_id']),
    itemCategory: readString(raw['item_category']),
    extra: readString(raw['extra']),
    bid: nullableNumber(raw['bid']),
    won: readFlag(raw['win']),
    usedDesc: readString(raw['used_desc']),
    canSwitchToAuction: readFlag(raw['apply_to_auction']),
    hasReport: readFlag(raw['have_used_data']),
    invoiceStatus: readString(raw['invoice_status']),
    activityHtml: readString(raw['activity']),
    featureHtml: readString(raw['feature']),
    updateHtml: readString(raw['update']),
    pushTitle: readString(raw['push_title']),
    pushContent: readString(raw['push_content']),
    imageUrl: readString(raw['channel']),
    peImageUrl: readString(raw['pe_channel']),
    explanation: readString(raw['explanation'])
  }
}

/** 与网页端一致的显示状态；now 为毫秒。 */
export function displayStatus(app: PromotionApplication, now: number): PromotionDisplayStatus {
  if (app.weekStart === null || app.endAt === null || now < app.weekStart) return app.status
  const during = now <= app.endAt
  if (app.status === 'ready') return during ? 'showing' : 'shown'
  return during ? app.status : 'expired'
}

export function toPositionTexts(
  setting: Readonly<Record<string, unknown>>
): Record<string, PositionText> {
  const out: Record<string, PositionText> = {}
  for (const [id, value] of Object.entries(setting)) {
    let parsed: Raw = {}
    try {
      parsed = asRecord(typeof value === 'string' ? JSON.parse(value) : value)
    } catch {
      // 某一项格式异常时只丢弃这一项
    }
    out[id] = {
      applyInstruction: readString(parsed['apply_instruction']),
      depositInstruction: readString(parsed['deposit_instruction'])
    }
  }
  return out
}

export function toApplicationsPage(data: unknown): Page<PromotionApplication> {
  const d = asRecord(data)
  const items = asArray(d['applications']).map((v) => toApplication(asRecord(v)))
  return { items, total: readNumber(d['count'], items.length) }
}

export function toPositionDetailPage(data: unknown): Page<PositionApplicationRow> {
  const d = asRecord(data)
  return {
    total: readNumber(d['count']),
    items: asArray(d['applications']).map((value) => {
      const r = asRecord(value)
      const invoiceStatus = readString(r['invoice_status'])
      return {
        applicationId: readString(r['application_id']),
        developerName: readString(r['user_name']),
        itemName: readString(r['item_name']),
        bid: nullableNumber(r['bid']),
        won: readFlag(r['win']),
        invoiceStatus,
        canApplyInvoice: invoiceStatus === CAN_APPLY_INVOICE
      }
    })
  }
}

export function toHistoryPage(data: unknown): Page<AuctionHistoryRow> {
  const d = asRecord(data)
  return {
    total: readNumber(d['count']),
    items: asArray(d['data']).map((value) => {
      const r = asRecord(value)
      return { startAt: readSeconds(r['start_time']), bid: readNumber(r['bid']) }
    })
  }
}

export function toReport(data: unknown): PromotionReport {
  const d = asRecord(data)
  return {
    itemName: readString(d['item_name']),
    startAt: readSeconds(d['start_time']),
    endAt: readSeconds(d['end_time']),
    diamonds: readNumber(d['diamond']),
    exposurePercent: readNumber(d['show_rate']),
    clickPercent: readNumber(d['click_rate'])
  }
}

const PE_POSITIONS = new Set(
  Object.values(PROMOTION_SLOTS)
    .filter((slot) => slot.platform === 'pe')
    .flatMap((slot) => [slot.applyPositionId, slot.auctionPositionId ?? ''])
    .filter(Boolean)
)

/**
 * 申请、修改与出价共用的请求体（网页镜像，promotion.md §4）；start_time 为秒，start_time_zone 为本地时区相对 UTC 的小时差。
 * 电脑版申请：channel 加推送标题与内容；手机版申请：pe_channel，没有推送字段；
 * 竞拍（含申请转竞拍）：第一步的内容加 bid，没有推送字段与 special_promotion。
 */
export function toApplicationBody(input: PromotionApplicationInput, timezoneOffsetHours: number) {
  const common = {
    position_id: input.positionId,
    start_time: Math.floor(input.weekStart / 1000),
    item_id: input.itemId,
    item_category: input.itemCategory,
    extra: input.extra,
    activity: input.activity ?? '',
    feature: input.feature ?? '',
    update: input.update ?? '',
    start_time_zone: timezoneOffsetHours
  }
  if (input.bid !== undefined) return { ...common, channel: input.imageUrl, bid: input.bid }
  const special = { special_promotion: input.specialPromotion }
  if (PE_POSITIONS.has(input.positionId))
    return { ...common, pe_channel: input.imageUrl, ...special }
  return {
    ...common,
    channel: input.imageUrl,
    push_title: input.pushTitle ?? '',
    push_content: input.pushContent ?? '',
    ...special
  }
}

/** 近期推荐：新服为 position 12，近期活动或更新为 13。 */
export function toHotItemBody(input: HotItemInput, timezoneOffsetHours: number) {
  return {
    position_id: input.kind === 'newGame' ? '12' : '13',
    start_time: Math.floor(input.weekStart / 1000),
    item_category: 'multi',
    item_id: input.itemId,
    extra: input.extra,
    activity: '',
    feature: input.feature,
    update: input.update,
    start_time_zone: timezoneOffsetHours
  }
}

export function toInvoiceBody(applicationId: string, input: InvoiceInput) {
  const company = input.kind === 'special' && input.company
  return {
    application_id: applicationId,
    invoice: {
      title_type: input.titleType,
      type: input.kind,
      title: input.title,
      taxpayer_identify: input.taxpayerId,
      receiver: input.receiver,
      receiver_telephone: input.receiverPhone,
      receiver_address: input.receiverAddress,
      ...(company
        ? {
            com_address: company.address,
            com_telephone: company.phone,
            com_card: company.bankAccount,
            com_bank: company.bank
          }
        : {})
    }
  }
}
