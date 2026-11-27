import { asArray, asRecord, readNumber, readString } from '../../mapping/read'
import { FLASH_SALE_RULES } from './rules'
import type {
  FlashSaleApplication,
  FlashSaleItem,
  FlashSaleQuota,
  FlashSaleStatus
} from './flash-sale.types'

const STATUS: readonly FlashSaleStatus[] = [
  'reviewing',
  'approved',
  'rejected',
  'cancelled',
  'offShelf',
  'onShelf'
]

// 封面取渠道 5 的图片
const COVER_CHANNEL = 5

export function toQuota(data: unknown): FlashSaleQuota {
  const d = asRecord(data)
  const limit = readNumber(d['daily_quota'], -1)
  const info = asRecord(d['res_info'])
  return {
    dailyLimit: limit >= 0 ? limit : FLASH_SALE_RULES.defaultDailyQuota,
    used: Object.fromEntries(Object.entries(info).map(([k, v]) => [k, readNumber(v)]))
  }
}

export function toFlashSaleItem(data: unknown): FlashSaleItem {
  const d = asRecord(data)
  const cover = asArray(d['channel'])
    .map(asRecord)
    .find((c) => readNumber(c['channel_id']) === COVER_CHANNEL)
  return {
    itemId: readString(d['item_id']),
    itemName: readString(d['item_name']),
    price: readNumber(d['price']),
    priceType: readString(d['price_type']),
    listed: readNumber(d['item_real_status']) === 1,
    coverUrl: readString(cover?.['channel_url'])
  }
}

export function toHistory(data: unknown): FlashSaleApplication[] {
  return asArray(asRecord(data)['res_info']).map((value) => {
    const r = asRecord(value)
    return {
      date: readString(r['date']),
      itemId: readString(r['item_id']),
      itemName: readString(r['item_name']),
      status: STATUS[readNumber(r['status'], -1)] ?? 'unknown'
    }
  })
}
