/** 收益页的数值显示；日期时间见 lib/date-format.ts。 */
const YUAN = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const COUNT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const FINE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 })

/** 金额：两位小数、千分位。 */
export const formatYuan = (n: number): string => YUAN.format(n)

/** 钻石、绿宝石与次数：千分位，最多两位小数。 */
export const formatCount = (n: number): string => COUNT.format(n)

/** 单次播放价值这类很小的数值保留到四位小数。 */
export const formatFine = (n: number): string => FINE.format(n)

/** 平台月份 YYYYMM 显示为 YYYY-MM；其他格式原样返回。 */
export const formatMonth = (month: string): string =>
  /^\d{6}$/.test(month) ? `${month.slice(0, 4)}-${month.slice(4)}` : month

/** 兑换比例显示为 “1: 1/rate”；为空或不大于 0 时为 1: 100。 */
export function exchangeRateText(rate: number | null): string {
  if (rate === null || rate <= 0) return '1: 100'
  return `1: ${Number((1 / rate).toFixed(4))}`
}
