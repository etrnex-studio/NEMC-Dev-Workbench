export type BatchGiftOrderStatus =
  'created' | 'paying' | 'delivering' | 'completed' | 'closed' | 'unknown'

export interface BatchGiftOrder {
  readonly id: string
  readonly totalCount: number
  /** 金额单位均为钻石。 */
  readonly estimatedAmount: number
  readonly actualAmount: number | null
  readonly successCount: number
  readonly failCount: number
  /** 发货结果未知的条数。 */
  readonly timeoutCount: number
  readonly status: BatchGiftOrderStatus
  readonly createdAt: number | null
  readonly hasReport: boolean
}

export type BatchGiftLineStatus =
  'pending' | 'success' | 'alreadyOwned' | 'uidNotFound' | 'failed' | 'timeout' | 'unknown'

export interface BatchGiftLine {
  readonly playerUid: string
  readonly itemId: string
  readonly itemName: string
  readonly price: number
  /** 折扣百分比，例如 80 表示八折。 */
  readonly discount: number
  /** 折后价 = floor(单价 × 折扣 / 100)。 */
  readonly finalPrice: number
  readonly status: BatchGiftLineStatus
  readonly failReason: string
}

export interface BatchGiftDetail {
  readonly status: BatchGiftOrderStatus
  readonly hasReport: boolean
  readonly lines: readonly BatchGiftLine[]
}

export interface BatchGiftOrderQuery {
  readonly orderId?: string
  readonly status?: Exclude<BatchGiftOrderStatus, 'unknown'>
  /** 起止日期（毫秒），按本地日期取整天。 */
  readonly from?: number
  readonly to?: number
}

export interface BatchGiftCreated {
  readonly totalCount: number
  /** 平台去重掉的条数。 */
  readonly dedupCount: number
  readonly estimatedAmount: number
}
