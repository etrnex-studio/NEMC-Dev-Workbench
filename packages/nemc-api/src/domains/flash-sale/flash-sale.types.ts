/** 日期一律为 YYYYMMDD 字符串，与平台一致。 */
export type FlashSaleDate = string

export interface FlashSaleQuota {
  readonly dailyLimit: number
  /** 各日期已占用的名额；-1 表示该日不可报名。 */
  readonly used: Readonly<Record<FlashSaleDate, number>>
}

export interface FlashSaleItem {
  readonly itemId: string
  readonly itemName: string
  readonly price: number
  /** 价格类型；只有 diamond 可以报名。 */
  readonly priceType: string
  readonly listed: boolean
  readonly coverUrl: string
}

export type FlashSaleStatus =
  'reviewing' | 'approved' | 'rejected' | 'cancelled' | 'offShelf' | 'onShelf' | 'unknown'

export interface FlashSaleApplication {
  readonly date: string
  readonly itemId: string
  readonly itemName: string
  readonly status: FlashSaleStatus
}

export interface FlashSaleInput {
  readonly itemId: string
  readonly date: FlashSaleDate
  readonly quantity: number
}
