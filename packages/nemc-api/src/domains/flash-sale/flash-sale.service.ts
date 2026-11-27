import { fail, isOk, ok, type Result, mapOk } from '@workbench/shared'
import {
  getCategory,
  postFlashSaleApply,
  postFlashSaleHistory,
  postFlashSaleNum
} from '../../endpoints/endpoints.gen'
import type { Transport } from '../../transport/transport'
import { toFlashSaleItem, toHistory, toQuota } from './flash-sale.mapper'
import type {
  FlashSaleApplication,
  FlashSaleDate,
  FlashSaleInput,
  FlashSaleItem,
  FlashSaleQuota
} from './flash-sale.types'

export interface FlashSaleService {
  quota(dates: readonly FlashSaleDate[]): Promise<Result<FlashSaleQuota>>
  /** 按作品 ID 精确查询手机版作品。 */
  findItem(itemId: string): Promise<Result<FlashSaleItem>>
  apply(input: FlashSaleInput): Promise<Result<null>>
  history(): Promise<Result<FlashSaleApplication[]>>
}

export function createFlashSaleService(transport: Transport): FlashSaleService {
  const post = (path: string, body?: unknown) => transport.request({ method: 'POST', path, body })
  return {
    quota: async (dates) => {
      const result = await post(postFlashSaleNum.path(), { date: dates.join(',') })
      return mapOk(result, (v) => toQuota(v))
    },
    findItem: async (itemId) => {
      const result = await transport.request({
        method: 'GET',
        path: getCategory.path('pe', itemId)
      })
      if (!isOk(result)) return result
      const item = toFlashSaleItem(result.value)
      // 与网页端一致：只接受 ID 与输入完全相同的作品
      return item.itemId === itemId
        ? ok(item)
        : fail('rejected', '没有找到该作品', { code: 'item_not_found' })
    },
    apply: async (input) => {
      const body = { item_id: input.itemId, date: input.date, flashsale_num: input.quantity }
      const result = await post(postFlashSaleApply.path(), body)
      return isOk(result) ? ok(null) : result
    },
    history: async () => {
      const result = await post(postFlashSaleHistory.path())
      return mapOk(result, (v) => toHistory(v))
    }
  }
}
