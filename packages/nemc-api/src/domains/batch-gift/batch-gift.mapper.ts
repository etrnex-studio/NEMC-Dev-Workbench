import {
  asArray,
  asRecord,
  readNumber,
  readSeconds,
  readString,
  type Page
} from '../../mapping/read'
import type {
  BatchGiftCreated,
  BatchGiftDetail,
  BatchGiftLine,
  BatchGiftLineStatus,
  BatchGiftOrder,
  BatchGiftOrderQuery,
  BatchGiftOrderStatus
} from './batch-gift.types'

const ORDER_STATUS: readonly BatchGiftOrderStatus[] = [
  'created',
  'paying',
  'delivering',
  'completed',
  'closed'
]

const LINE_STATUS: Readonly<Record<string, BatchGiftLineStatus>> = {
  pending: 'pending',
  success: 'success',
  already_owned: 'alreadyOwned',
  uid_not_found: 'uidNotFound',
  failed: 'failed',
  timeout: 'timeout'
}

const orderStatus = (value: unknown): BatchGiftOrderStatus => {
  const s = readString(value)
  return (ORDER_STATUS as readonly string[]).includes(s) ? (s as BatchGiftOrderStatus) : 'unknown'
}

function toOrder(value: unknown): BatchGiftOrder {
  const o = asRecord(value)
  const actual = readNumber(o['actual_amount'], Number.NaN)
  return {
    id: readString(o['_id']),
    totalCount: readNumber(o['total_count']),
    estimatedAmount: readNumber(o['estimated_amount']),
    actualAmount: Number.isNaN(actual) ? null : actual,
    successCount: readNumber(o['success_count']),
    failCount: readNumber(o['fail_count']),
    timeoutCount: readNumber(o['timeout_count']),
    status: orderStatus(o['status']),
    createdAt: readSeconds(o['created_at']),
    hasReport: readString(o['report_url']) !== ''
  }
}

export function toOrdersPage(data: unknown): Page<BatchGiftOrder> {
  const d = asRecord(data)
  return { items: asArray(d['orders']).map(toOrder), total: readNumber(d['total']) }
}

function toLine(value: unknown): BatchGiftLine {
  const l = asRecord(value)
  const price = readNumber(l['price'])
  const discount = readNumber(l['discount'], 100)
  return {
    playerUid: readString(l['player_uid']),
    itemId: readString(l['item_id']),
    itemName: readString(l['item_name']),
    price,
    discount,
    finalPrice: Math.floor((price * discount) / 100),
    status: LINE_STATUS[readString(l['status'])] ?? 'unknown',
    failReason: readString(l['fail_reason'])
  }
}

export function toDetail(data: unknown): BatchGiftDetail {
  const d = asRecord(data)
  return {
    status: orderStatus(d['status']),
    hasReport: readString(d['report_url']) !== '',
    lines: asArray(d['items']).map(toLine)
  }
}

export function toCreated(data: unknown): BatchGiftCreated {
  const d = asRecord(data)
  return {
    totalCount: readNumber(d['total_count']),
    dedupCount: readNumber(d['dedup_count']),
    estimatedAmount: readNumber(d['estimated_amount'])
  }
}

const startOfDay = (ms: number): number => {
  const d = new Date(ms)
  return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 1000)
}

/** 列表筛选：结束日取当天最后一秒，与网页端一致。 */
export function toOrderQuery(query: BatchGiftOrderQuery) {
  return {
    order_id: query.orderId || undefined,
    status: query.status,
    begin_time: query.from === undefined ? undefined : startOfDay(query.from),
    end_time: query.to === undefined ? undefined : startOfDay(query.to) + 86_399
  }
}
