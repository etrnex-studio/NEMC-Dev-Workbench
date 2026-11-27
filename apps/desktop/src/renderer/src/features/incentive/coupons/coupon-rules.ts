/** 作品推广券的日期与状态规则，与网页端一致（docs/internal/platform/features/incentive-coupons.md §6）。 */
const DAY = 86_400_000

/** 推广周期从开始日起共 7 天，结束日为开始日 + 6 天。 */
export const PERIOD_TAIL = 6 * DAY

// 30 天内过期标为“即将过期”
const EXPIRING = 30 * DAY

const startOfDay = (ms: number): number => {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** 开始日只能是周六，且该周六往前一周的零点仍晚于现在（即至少提前一周）。 */
export function isStartAllowed(day: number, now: number): boolean {
  const start = startOfDay(day)
  const weekBefore = new Date(start)
  weekBefore.setDate(weekBefore.getDate() - 7)
  return new Date(start).getDay() === 6 && weekBefore.getTime() > now
}

export type CouponExpiry = 'normal' | 'expiring' | 'expired'

export function couponExpiry(expireAt: number | null, now: number): CouponExpiry {
  if (expireAt === null) return 'normal'
  const left = expireAt - now
  if (left > EXPIRING) return 'normal'
  return left > 0 ? 'expiring' : 'expired'
}

export type UsageStatus = 'waiting' | 'exposing' | 'pending' | 'done'

/** 使用记录状态：开始前等待中，周期内曝光中，结束后按是否已有效果数据区分。 */
export function usageStatus(startAt: number | null, hasData: boolean, now: number): UsageStatus {
  const start = startAt ?? 0
  if (now < start) return 'waiting'
  if (now <= start + PERIOD_TAIL) return 'exposing'
  return hasData ? 'done' : 'pending'
}
