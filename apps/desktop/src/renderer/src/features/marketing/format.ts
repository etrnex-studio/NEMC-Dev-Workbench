/** 平台功能页的周期与日期文本；平台时间统一按本地时区展示。 */
import { formatMonthDay, pad2 } from '../../lib/date-format'

/** 推广周期：周一至周日。 */
export function formatWeek(weekStart: number): string {
  const start = new Date(weekStart)
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)
  return `${formatMonthDay(start)} ~ ${formatMonthDay(end)}`
}

/** YYYYMMDD → YYYY-MM-DD，并返回星期几（0 为周日）。 */
export function parseYmd(value: string): { label: string; weekday: number } {
  const y = Number(value.slice(0, 4))
  const m = Number(value.slice(4, 6))
  const d = Number(value.slice(6, 8))
  return { label: `${y}-${pad2(m)}-${pad2(d)}`, weekday: new Date(y, m - 1, d).getDay() }
}
