/** 日期与时间的显示文本：一律按本地时区，空值显示为 “-”。 */
type Time = number | Date

/** 两位数补零。 */
export const pad2 = (n: number): string => String(n).padStart(2, '0')

/** YYYY-MM-DD；分隔符可换成 “.” 或空串（YYYYMMDD）。 */
export function formatDate(time: Time | null, separator = '-'): string {
  if (time === null) return '-'
  const d = new Date(time)
  return [d.getFullYear(), pad2(d.getMonth() + 1), pad2(d.getDate())].join(separator)
}

/** MM-DD；分隔符可换成 “.”。 */
export function formatMonthDay(time: Time, separator = '-'): string {
  const d = new Date(time)
  return `${pad2(d.getMonth() + 1)}${separator}${pad2(d.getDate())}`
}

/** YYYY-MM-DD HH:mm（24 小时）。 */
export function formatDateTimeMin(time: Time | null): string {
  if (time === null) return '-'
  const d = new Date(time)
  return `${formatDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** YYYY-MM-DD HH:mm:ss（24 小时）。 */
export function formatDateTimeSec(time: Time | null): string {
  if (time === null) return '-'
  const d = new Date(time)
  return `${formatDateTimeMin(d)}:${pad2(d.getSeconds())}`
}

/** 所在日期本地 0 点的毫秒时间戳。 */
export function startOfDay(ms: number): number {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
