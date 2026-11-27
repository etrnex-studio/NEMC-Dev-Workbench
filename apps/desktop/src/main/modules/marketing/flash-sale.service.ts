import {
  candidateDates,
  FLASH_SALE_RULES,
  isDateFull,
  itemIneligibility
} from '@workbench/nemc-api'
import { isOk, ok, type Result } from '@workbench/shared'
import type { FlashSaleCalendar, FlashSaleItemCheck } from '../../../shared/dto/marketing'
import type { MarketingService } from './marketing.service'
import { safeImageUrl } from '../../infra/image-url'

export interface FlashSalePageService {
  /** 今天起第 9 至 22 天之间的周五至周日，以及各日名额。 */
  calendar(): Promise<Result<FlashSaleCalendar>>
  findItem(itemId: string): Promise<Result<FlashSaleItemCheck>>
}

export function createFlashSalePageService(
  marketing: MarketingService,
  today: () => Date = () => new Date()
): FlashSalePageService {
  return {
    calendar: () =>
      marketing.read(async (client) => {
        const dates = candidateDates(today())
        const quota = await client.flashSale.quota(dates)
        if (!isOk(quota)) return quota
        const { minQuantity, maxQuantity, quantityStep, salePrice, minPrice } = FLASH_SALE_RULES
        return ok({
          dailyLimit: quota.value.dailyLimit,
          days: dates.map((date) => ({
            date,
            used: quota.value.used[date] ?? 0,
            full: isDateFull(quota.value, date)
          })),
          rules: { minQuantity, maxQuantity, quantityStep, salePrice, minPrice }
        })
      }),
    findItem: (itemId) =>
      marketing.read(async (client) => {
        const item = await client.flashSale.findItem(itemId)
        if (!isOk(item)) return item
        const safe = { ...item.value, coverUrl: safeImageUrl(item.value.coverUrl) }
        return ok({ item: safe, ineligibility: itemIneligibility(item.value) })
      })
  }
}
