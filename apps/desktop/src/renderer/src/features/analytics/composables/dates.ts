import type { AnalyticsDateRange } from '../../../../../shared/dto/analytics'
import { formatDate } from '../../../lib/date-format'

/** 日期选择器的值：本地 0 点的毫秒时间戳。 */
export type PickerRange = [number, number]

/** 今天本地 0 点加减若干天。 */
export function dayStart(offset = 0): number {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset).getTime()
}

/** 今天加减若干个月（日不变）。 */
export function monthsFromToday(offset: number): number {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth() + offset, d.getDate()).getTime()
}

/** 截至昨天的最近 n 天。 */
export const lastDays = (n: number): PickerRange => [dayStart(-n), dayStart(-1)]

/** 本月 1 日到本月最后一天。 */
export function thisMonth(): PickerRange {
  const d = new Date()
  return [
    new Date(d.getFullYear(), d.getMonth(), 1).getTime(),
    new Date(d.getFullYear(), d.getMonth() + 1, 0).getTime()
  ]
}

export const toRange = ([from, to]: PickerRange): AnalyticsDateRange => ({
  from: formatDate(from),
  to: formatDate(to)
})

/** 月份选择器的值取所选月份的 1 日，结束月份展开到该月最后一天。 */
export function monthRange([from, to]: PickerRange): AnalyticsDateRange {
  const end = new Date(to)
  return {
    from: formatDate(new Date(from).setDate(1)),
    to: formatDate(new Date(end.getFullYear(), end.getMonth() + 1, 0))
  }
}

/** 两端都计入的天数。 */
export const spanDays = ([from, to]: PickerRange): number =>
  Math.round((to - from) / 86_400_000) + 1

/** 相隔的整月数，不足一个月的部分舍去；与网页端 moment 的 diff(…, 'months') 一致。 */
export function monthsBetween([from, to]: PickerRange): number {
  const a = new Date(from)
  const b = new Date(to)
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth()
  return b.getDate() < a.getDate() ? months - 1 : months
}

/** 范围内的每一天（YYYY-MM-DD）。 */
export function datesIn({ from, to }: AnalyticsDateRange): string[] {
  const dates: string[] = []
  const end = new Date(`${to}T00:00:00`).getTime()
  for (let d = new Date(`${from}T00:00:00`); d.getTime() <= end; d.setDate(d.getDate() + 1)) {
    dates.push(formatDate(d))
  }
  return dates
}
