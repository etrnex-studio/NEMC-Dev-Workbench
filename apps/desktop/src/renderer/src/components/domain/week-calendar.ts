/** 月历网格：周一开头，固定 6 行 × 7 列，与网页端的申请日历一致。 */
export type Week = readonly Date[]

const DAY = 86_400_000

export const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate())

export const addDays = (d: Date, n: number): Date =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

/** month 从 0 开始。 */
export function monthGrid(year: number, month: number): Week[] {
  const first = new Date(year, month, 1)
  // getDay：周日为 0，换算成周一为 0 的偏移
  const offset = (first.getDay() + 6) % 7
  const start = addDays(first, -offset)
  return Array.from({ length: 6 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d))
  )
}

export const sameDay = (a: Date, b: Date): boolean =>
  startOfDay(a).getTime() === startOfDay(b).getTime()

export const weekStartMs = (week: Week): number => startOfDay(week[0] ?? new Date()).getTime()

export const daysBetween = (a: Date, b: Date): number =>
  Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY)
