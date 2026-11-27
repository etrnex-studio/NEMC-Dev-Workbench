import type { RankNewBoard } from '../../../../../shared/dto/analytics'
import { formatDate, formatMonthDay } from '../../../lib/date-format'

/** 新品热门的下载量：<1000 原值，<1 万 x.xk，之后为 1w+、5w+、10w+、100w+。 */
export function downloadText(n: number): string {
  if (n < 1_000) return String(n)
  if (n < 10_000) return `${(n / 1_000).toFixed(1)}k`
  if (n < 50_000) return '1w+'
  if (n < 100_000) return '5w+'
  return n < 1_000_000 ? '10w+' : '100w+'
}

/** 热门排名的变化：上一期名次大于 0 时比较，名次数字变小为上升。 */
export function rankMove(
  rank: number,
  lastRank: number
): { trend: 'up' | 'down' | 'same'; n: number } {
  if (lastRank <= 0) return { trend: 'same', n: rank }
  const diff = lastRank - rank
  return { trend: diff > 0 ? 'up' : diff < 0 ? 'down' : 'same', n: Math.abs(diff) }
}

const local = (date: string): Date => new Date(`${date}T00:00:00`)

/** 距某天（YYYY-MM-DD）已过去的天数。 */
export const daysSince = (date: string, now = Date.now()): number =>
  Math.max(0, Math.floor((now - local(date).getTime()) / 86_400_000))
const iso = (d: Date): string => formatDate(d)

/** 默认期数：本周四；早于本周五 18:00 时取上周四（周一为一周开始）。 */
export function defaultPeriodEnd(now = new Date()): string {
  const monday = (now.getDay() + 6) % 7
  const thursday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - monday + 3)
  const fridayEvening = new Date(
    thursday.getFullYear(),
    thursday.getMonth(),
    thursday.getDate() + 1,
    18
  )
  if (now < fridayEvening) thursday.setDate(thursday.getDate() - 7)
  return iso(thursday)
}

export interface PeriodOption {
  readonly value: string
  readonly year: number
  readonly n: number
  readonly from: string
  readonly to: string
}

/** 从第 week 期倒数到第 1 期，每期往前推 7 天；值为该期结束日。 */
export function periodOptions(period: RankNewBoard['period']): PeriodOption[] {
  if (!period || period.week <= 0) return []
  return Array.from({ length: period.week }, (_, k) => {
    const end = local(period.endDate)
    end.setDate(end.getDate() - 7 * k)
    const start = new Date(end)
    start.setDate(start.getDate() - 6)
    return {
      value: iso(end),
      year: end.getFullYear(),
      n: period.week - k,
      from: formatMonthDay(start, '.'),
      to: formatMonthDay(end, '.')
    }
  })
}
