import {
  asArray,
  asRecord,
  readNumber,
  readSeconds,
  readString,
  type Page
} from '../../mapping/read'
import type {
  CouponActivity,
  CouponCandidate,
  CouponEffect,
  CouponTexts,
  CouponUsagePage,
  CouponUseInput,
  PromotionCoupon
} from './coupons.types'

const records = (value: unknown) => asArray(value).map(asRecord)

/** 倍数字段缺失或不是数字时为 null，界面不显示该项。 */
function readRate(value: unknown): number | null {
  const n = readNumber(value, Number.NaN)
  return Number.isNaN(n) ? null : n
}

export function toCouponPage(data: unknown): Page<PromotionCoupon> {
  const d = asRecord(data)
  return {
    items: records(d['data']).map((c) => ({
      id: readString(c['coupon_id']),
      name: readString(c['coupon_name']),
      description: readString(c['coupon_desc']),
      type: readString(c['coupon_type']),
      expireAt: readSeconds(c['expire_date'])
    })),
    total: readNumber(d['count'])
  }
}

export function toCouponTexts(setting: unknown): CouponTexts {
  const s = asRecord(setting)
  return {
    emptyHtml: readString(s['no_coupon_instruction']),
    instructionHtml: readString(s['coupon_instruction']),
    useInstructionHtml: readString(s['coupon_use_instruction'])
  }
}

export function toUsagePage(data: unknown): CouponUsagePage {
  const d = asRecord(data)
  return {
    items: records(d['data']).map((u) => ({
      id: readString(u['coupon_id']),
      itemName: readString(u['item_name']),
      startAt: readSeconds(u['start_time']),
      hasData: Boolean(u['have_used_data'])
    })),
    total: readNumber(d['count']),
    using: readNumber(d['using_count'])
  }
}

function exposureLevelOf(text: string): CouponEffect['exposureLevel'] {
  if (text.includes('优')) return 'better'
  return text.includes('劣') ? 'worse' : 'neutral'
}

export function toCouponEffect(data: unknown): CouponEffect {
  const d = asRecord(data)
  const quality = readString(d['exposure_quality'])
  return {
    id: readString(d['coupon_id']),
    itemName: readString(d['item_name']),
    startAt: readSeconds(d['start_time']),
    type: readString(d['coupon_type']),
    expireAt: readSeconds(d['expire_date']),
    shownUpRate: readRate(d['shown_up_rate']),
    diamondAmountUpRate: readRate(d['diamond_amount_up_rate']),
    clickUpRate: readRate(d['click_up_rate']),
    buyUpRate: readRate(d['buy_up_rate']),
    diamondUpRate: readRate(d['diamond_up_rate']),
    exposureQuality: quality,
    exposureLevel: exposureLevelOf(quality),
    usedDesc: readString(d['used_desc'])
  }
}

export function toCandidates(data: unknown): CouponCandidate[] {
  return records(asRecord(data)['item']).map((i) => ({
    itemId: readString(i['item_id']),
    itemName: readString(i['item_name']),
    rejectReason: readString(i['reject_reason'])
  }))
}

/** start_time 为秒；coupon_ids 为所选推广券的 coupon_id。 */
export const toUseBody = (input: CouponUseInput): Record<string, unknown> => ({
  start_time: Math.floor(input.startAt / 1000),
  promotion_item_id: input.itemId,
  coupon_ids: input.couponIds
})

function toApply(value: unknown): CouponActivity['apply'] {
  if (typeof value !== 'object' || value === null) return null
  const a = asRecord(value)
  return { discount: readNumber(a['discount']), status: readString(a['status']) }
}

function toActivity(value: unknown): CouponActivity {
  const a = asRecord(value)
  return {
    id: readString(a['activity_id']),
    name: readString(a['activity_name']),
    instruction: readString(a['activity_instruction']),
    beginAt: readSeconds(a['begin_at']),
    endAt: readSeconds(a['end_at']),
    minDiscount: readNumber(a['min_discount']),
    maxDiscount: readNumber(a['max_discount']),
    effectType: readString(a['effect_type']),
    items: records(a['allow_items']).map((i) => ({
      itemId: readString(i['item_id']),
      itemName: readString(i['item_name']),
      priType: readNumber(i['pri_type']),
      subType: readNumber(i['sub_type'])
    })),
    apply: toApply(a['apply'])
  }
}

export const toCouponActivities = (data: unknown): CouponActivity[] =>
  asArray(asRecord(data)['coupon_activities']).map(toActivity)
