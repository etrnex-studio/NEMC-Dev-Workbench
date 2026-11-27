import type { FlashSaleDate, FlashSaleItem, FlashSaleQuota } from './flash-sale.types'

/** 周末秒杀的报名规则（网页端前端规则，证据 B；服务端是否同样校验不确定）。 */
export const FLASH_SALE_RULES = {
  defaultDailyQuota: 15,
  minQuantity: 1000,
  maxQuantity: 10_000,
  quantityStep: 1000,
  /** 原价不低于 100 钻石才能报名；秒杀价固定展示为 100。 */
  minPrice: 100,
  salePrice: 100,
  /** 只能报今天之后第 9 至第 22 天之间的周五、周六、周日。 */
  earliestDays: 9,
  latestDays: 22,
  weekdays: [5, 6, 0]
} as const

const pad = (n: number): string => String(n).padStart(2, '0')

export const toFlashSaleDate = (d: Date): FlashSaleDate =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`

/** 按本地时间列出可报名的日期（尚未扣除名额）。 */
export function candidateDates(today: Date): FlashSaleDate[] {
  const dates: FlashSaleDate[] = []
  for (
    let offset = FLASH_SALE_RULES.earliestDays;
    offset <= FLASH_SALE_RULES.latestDays;
    offset++
  ) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset)
    if ((FLASH_SALE_RULES.weekdays as readonly number[]).includes(d.getDay()))
      dates.push(toFlashSaleDate(d))
  }
  return dates
}

export function isDateFull(quota: FlashSaleQuota, date: FlashSaleDate): boolean {
  const used = quota.used[date] ?? 0
  return used === -1 || used >= quota.dailyLimit
}

export function isQuantityValid(quantity: number): boolean {
  const { minQuantity, maxQuantity, quantityStep } = FLASH_SALE_RULES
  return (
    Number.isInteger(quantity) &&
    quantity >= minQuantity &&
    quantity <= maxQuantity &&
    quantity % quantityStep === 0
  )
}

export type ItemIneligibility = 'notListed' | 'notDiamond' | 'priceTooLow'

/** 作品能否报名；可以时返回 null。 */
export function itemIneligibility(item: FlashSaleItem): ItemIneligibility | null {
  if (!item.listed) return 'notListed'
  if (item.priceType !== 'diamond') return 'notDiamond'
  return item.price < FLASH_SALE_RULES.minPrice ? 'priceTooLow' : null
}
