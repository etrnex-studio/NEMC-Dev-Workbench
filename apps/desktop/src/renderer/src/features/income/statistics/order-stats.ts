/** 收益统计的前端汇总：日期跨度校验、每日消费趋势与分成合计。 */
import type { IncomeOrder } from '../../../../../shared/dto/income'
import { formatMonthDay, startOfDay } from '../../../lib/date-format'

const DAY = 86_400_000

/** 跨度满一年（按日历）不允许查询。 */
export function spansYear(from: number, to: number): boolean {
  const limit = new Date(from)
  limit.setFullYear(limit.getFullYear() + 1)
  return to >= limit.getTime()
}

export interface DailyTrend {
  readonly labels: string[]
  readonly diamonds: number[]
  readonly points: number[]
}

/** 订单的日期与表格的“日期”列一致：取发货时间（网页端显示的就是它），没有时用下单时间。 */
const dayOf = (order: IncomeOrder): number | null => order.shippedAt ?? order.createdAt

/** 按订单日期汇总钻石与绿宝石消费；区间内没有订单的日子记为 0。 */
export function dailyTrend(orders: readonly IncomeOrder[], from: number, to: number): DailyTrend {
  const days: number[] = []
  for (let d = startOfDay(from); d <= to; d = startOfDay(d + DAY + 3_600_000)) days.push(d)
  const index = new Map(days.map((d, i) => [d, i]))
  const diamonds = days.map(() => 0)
  const points = days.map(() => 0)
  for (const order of orders) {
    const at = dayOf(order)
    if (at === null) continue
    const i = index.get(startOfDay(at))
    if (i === undefined) continue
    const series = order.currency === 'diamond' ? diamonds : points
    series[i] = (series[i] ?? 0) + order.amount
  }
  return { labels: days.map((d) => formatMonthDay(d)), diamonds, points }
}

/** 分成金额合计；没有分成比例时为 null。 */
export function shareTotal(orders: readonly IncomeOrder[]): number | null {
  if (!orders[0]?.shareRate) return null
  return orders.reduce((sum, o) => sum + (o.shareAmount ?? 0), 0)
}
