import {
  asArray,
  asRecord,
  readFlag,
  readNumber,
  readSeconds,
  readString,
  type Page
} from '../../mapping/read'
import type {
  IncentiveAccount,
  IncentiveActivityDetail,
  IncentiveActivitySummary,
  IncentiveHistoryRow,
  IncentiveHistoryStatus,
  IncentiveItemAction,
  IncentiveItemStatus,
  IncentiveJoinState,
  IncentiveStep,
  IncentiveSubmittedItem,
  IncentiveTag,
  IncentiveValidItem,
  IncentiveZoneConfig
} from './incentive.types'

const TAGS: readonly IncentiveTag[] = [1, 2, 3, 4, 5, 6, 7]
const toTag = (value: unknown): IncentiveTag | undefined =>
  TAGS.find((t) => t === readNumber(value, -1))

const records = (value: unknown) => asArray(value).map(asRecord)

/** 标签只保留 tag_visible 为 1 的，按 tag_weight 从大到小（与网页端一致）。 */
export function toZoneConfig(data: unknown): IncentiveZoneConfig {
  const d = asRecord(data)
  const tags = records(d['tag_config'])
    .filter((t) => readNumber(t['tag_visible']) === 1)
    .sort((a, b) => readNumber(b['tag_weight']) - readNumber(a['tag_weight']))
    .map((t) => toTag(t['tag_type']))
    .filter((t): t is IncentiveTag => t !== undefined)
  return {
    notices: records(d['notice_list']).map((n) => ({
      text: readString(n['text']),
      url: readString(n['url'])
    })),
    noticeIntervalSec: readNumber(d['notice_interval']),
    banners: records(d['banner_list']).map((b) => ({
      imageUrl: readString(b['image_url']),
      jumpTarget: readString(b['jump_target'])
    })),
    tags
  }
}

/** 只读取本月激励金与协议标记；users/me 中的人身与收款信息不读取。 */
export function toIncentiveAccount(me: unknown): IncentiveAccount {
  const m = asRecord(me)
  return {
    monthFund: readNumber(m['cur_month_incentive_fund']),
    agreementRequired: readFlag(asRecord(m['agreement'])['bonus_agreement'])
  }
}

function toSummary(value: unknown): IncentiveActivitySummary {
  const a = asRecord(value)
  return {
    id: readString(a['_id']),
    name: readString(a['activity_name']),
    bannerUrl: readString(a['banner']),
    joined: readFlag(a['is_join']) || readNumber(a['is_join']) > 0,
    beginAt: readSeconds(a['begin_at']),
    endAt: readSeconds(a['end_at']),
    tags: asArray(a['tags'])
      .map(toTag)
      .filter((t): t is IncentiveTag => t !== undefined),
    introduceHtml: readString(a['activity_introduce'])
  }
}

export function toActivityPage(data: unknown): Page<IncentiveActivitySummary> {
  const d = asRecord(data)
  return { items: asArray(d['activity_list']).map(toSummary), total: readNumber(d['count']) }
}

function toJoinState(value: unknown): IncentiveJoinState {
  const n = readNumber(value)
  if (n === 1) return 'auto'
  return n > 0 || readFlag(value) ? 'joined' : 'none'
}

const ITEM_STATUS: readonly IncentiveItemStatus[] = ['reviewing', 'accept']

function toSubmitted(value: unknown): IncentiveSubmittedItem {
  const s = asRecord(value)
  const status = readString(s['status'])
  return {
    itemId: readString(s['item_id']),
    itemName: readString(s['item_name']),
    price: readString(s['item_price']),
    status: ITEM_STATUS.find((x) => x === status) ?? 'other'
  }
}

function toSteps(value: unknown): IncentiveStep[] {
  return records(value)
    .map((s) => ({ name: readString(s['step_name']), at: readNumber(s['timestamp']) }))
    .sort((a, b) => a.at - b.at)
}

export function toActivityDetail(data: unknown, id: string): IncentiveActivityDetail {
  const d = asRecord(data)
  const html = (key: string) => readString(d[key])
  return {
    id,
    name: html('activity_name'),
    needsSignUp: readNumber(d['activity_type']) === 2,
    beginAt: readSeconds(d['begin_at']),
    endAt: readSeconds(d['end_at']),
    signUpBeginAt: readNumber(d['sign_up_begin_at']) ? readSeconds(d['sign_up_begin_at']) : null,
    signUpEndAt: readNumber(d['sign_up_end_at']) ? readSeconds(d['sign_up_end_at']) : null,
    introduceTime: readNumber(d['introduce_time']),
    rewardHtml: html('activity_reward_desc'),
    conditionHtml: html('join_condition_desc'),
    introduceHtml: html('activity_introduce'),
    introduceExHtml: html('activity_introduce_ex'),
    noticeHtml: html('activity_notice'),
    steps: toSteps(d['activity_step_time']),
    joinState: toJoinState(d['is_join']),
    canJoin: readFlag(d['can_join']),
    needSubmitItem: readFlag(d['need_submit_item']),
    submitTipsHtml: html('submit_item_tips'),
    submitMax: readNumber(d['submit_item_max_cnt']),
    submitted: asArray(d['submit_item_list']).map(toSubmitted)
  }
}

export function toValidItemPage(data: unknown): Page<IncentiveValidItem> {
  const d = asRecord(data)
  return {
    items: records(d['item']).map((i) => ({
      itemId: readString(i['item_id']),
      itemName: readString(i['item_name']),
      price: readString(i['item_price'])
    })),
    total: readNumber(d['count'])
  }
}

export const toItemChangeBody = (
  action: IncentiveItemAction,
  itemIds: readonly string[]
): Record<string, readonly string[]> =>
  action === 'add' ? { add_item_ids: itemIds } : { del_item_ids: itemIds }

const HISTORY_STATUS: readonly IncentiveHistoryStatus[] = [0, 1, 2, 3]

export function toHistoryPage(data: unknown): Page<IncentiveHistoryRow> {
  const d = asRecord(data)
  return {
    items: records(d['incentive_details']).map((r) => ({
      month: readString(r['month']),
      source: readString(r['source']),
      amount: readNumber(r['incentive_count']),
      status: HISTORY_STATUS.find((s) => s === readNumber(r['status'], -1)) ?? null
    })),
    total: readNumber(d['count'])
  }
}
