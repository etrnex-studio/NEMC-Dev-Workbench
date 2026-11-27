/** 激励专区的金额显示；日期时间见 lib/date-format.ts。 */
const AMOUNT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

/** 激励金：千分位，最多两位小数。 */
export const formatAmount = (n: number): string => AMOUNT.format(n)
