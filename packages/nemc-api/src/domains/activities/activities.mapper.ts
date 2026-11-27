import { voucherBody } from '../../files/filepicker'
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
import type {
  ActivityCandidate,
  ActivityJoinStatus,
  DiscountActivity,
  DiscountActivityType,
  DiscountGroup,
  DiscountJoinedItem,
  ReviewActivityDetail,
  ReviewActivitySummary,
  ReviewJoinedItem,
  ReviewJoinInput
} from './activities.types'

const TYPES: readonly DiscountActivityType[] = ['discount', 'sale', 'rebate']
const STATUSES: readonly ActivityJoinStatus[] = ['reviewing', 'accept', 'reject', 'init']

const joinStatus = (value: unknown): ActivityJoinStatus => {
  const s = readString(value)
  return (STATUSES as readonly string[]).includes(s) ? (s as ActivityJoinStatus) : 'unknown'
}

const optionalNumber = (value: unknown): number | null => {
  const n = readNumber(value, Number.NaN)
  return Number.isNaN(n) ? null : n
}

function toGroup(raw: Raw): DiscountGroup {
  const threshold = optionalNumber(raw['rebate_max_num'])
  const amount = optionalNumber(raw['rebate_discount_num'])
  return {
    moduleId: readString(raw['module_id']),
    itemTypes: asArray(raw['item_pri_type_list']).map((v) => readNumber(v)),
    minDiscount: readNumber(raw['min_discount'], 1),
    maxDiscount: readNumber(raw['max_discount'], 100),
    minPrice: readNumber(raw['min_diamond']),
    rebate: threshold !== null && amount !== null ? { threshold, amount } : null,
    priceLockDays: optionalNumber(raw['price_update_limit_day']),
    firstOnlineFrom: readSeconds(raw['min_item_first_online_time']),
    firstOnlineTo: readSeconds(raw['max_item_first_online_time'])
  }
}

/** 没有当前活动（activity_id 为空）时返回 null。 */
export function toDiscountActivity(data: unknown): DiscountActivity | null {
  const d = asRecord(data)
  const id = readString(d['activity_id'])
  if (!id) return null
  return {
    id,
    name: readString(d['activity_name']),
    type: TYPES[readNumber(d['activity_type'], -1)] ?? 'unknown',
    beginAt: readSeconds(d['begin_at']),
    endAt: readSeconds(d['end_at']),
    applyEndAt: readSeconds(d['apply_end_at']),
    instructionHtml: readString(d['activity_instruction']),
    partitions: asArray(d['activity_partition']).map((v) => {
      const p = asRecord(v)
      return {
        id: readString(p['partition_id']),
        name: readString(p['partition_name']),
        ruleHtml: readString(p['partition_rule'])
      }
    }),
    groups: asArray(d['activity_modules']).map((v) => toGroup(asRecord(v)))
  }
}

export function toCandidates(data: unknown): ActivityCandidate[] {
  return asArray(asRecord(data)['items']).map((v) => {
    const i = asRecord(v)
    return {
      itemId: readString(i['item_id']),
      itemName: readString(i['item_name']),
      price: readNumber(i['price']),
      priceType: readString(i['price_type'], 'diamond'),
      inAdPlan: readNumber(i['adv_obtain_num']) > 0
    }
  })
}

export function toDiscountJoined(data: unknown): DiscountJoinedItem[] {
  return asArray(asRecord(data)['items']).map((v) => {
    const i = asRecord(v)
    return {
      itemId: readString(i['item_id']),
      itemName: readString(i['item_name']),
      price: readNumber(i['price']),
      status: joinStatus(i['discount_activity_status']),
      discount: readNumber(i['discount_activity_discount'], 100),
      partitionId: readString(i['discount_activity_partition_id']),
      partitionStatus: joinStatus(i['discount_activity_partition_status'])
    }
  })
}

export function toReviewPage(data: unknown): Page<ReviewActivitySummary> {
  const d = asRecord(data)
  return {
    total: readNumber(d['count']),
    items: asArray(d['data']).map((v) => {
      const a = asRecord(v)
      const link = readString(a['outer_link'])
      return {
        id: readString(a['activity_id']),
        name: readString(a['activity_name']),
        beginAt: readSeconds(a['begin_at']),
        endAt: readSeconds(a['end_at']),
        applyEndAt: readSeconds(a['apply_end_at']),
        instructionHtml: readString(a['activity_instruction']),
        bannerUrl: readString(a['banner']),
        outerLink: readFlag(a['outer_link_enable']) && link ? link : null
      }
    })
  }
}

export function toReviewDetail(data: unknown): ReviewActivityDetail {
  const d = asRecord(data)
  return {
    id: readString(d['activity_id']),
    name: readString(d['activity_name']),
    beginAt: readSeconds(d['begin_at']),
    endAt: readSeconds(d['end_at']),
    applyEndAt: readSeconds(d['apply_end_at']),
    descriptionHtml: readString(d['activity_description']),
    modules: asArray(d['activity_modules']).map((v) => {
      const m = asRecord(v)
      return {
        id: readString(m['module_id']),
        name: readString(m['module_name']),
        descriptionHtml: readString(m['module_description'])
      }
    })
  }
}

export function toReviewJoined(data: unknown): ReviewJoinedItem[] {
  return asArray(asRecord(data)['items']).map((v) => {
    const i = asRecord(v)
    return { itemName: readString(i['item_name']), status: joinStatus(i['status']) }
  })
}

export function toReviewJoinBody(input: ReviewJoinInput) {
  return {
    item_id: input.itemId,
    apply_intro: input.introHtml,
    image_list: input.images.map(voucherBody),
    video_info_list: input.video
      ? [{ url: voucherBody(input.video.voucher), size: input.video.size }]
      : []
  }
}
