/** 数据工具的日期：本机日期 YYYY-MM-DD；范围按网页端的规则校验，不填时给默认范围。 */
import { z } from 'zod'
import { fail, ok, type Result } from '@workbench/shared'
import type { RangeRule } from '../../../../../shared/analytics-rules'
import type { AnalyticsDateRange } from '../../../../../shared/dto/analytics'

const DAY_MS = 86_400_000
const pad2 = (n: number): string => String(n).padStart(2, '0')
const format = (d: Date): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

export const dateArg = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
export const monthArg = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .optional()

/** 今天加减若干天（本地时区）。 */
export function localDay(offset: number, now = new Date()): string {
  return format(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset))
}

/** 今天加减若干个月，日不变；网页端月度明细的参照日用它。 */
export function localMonthsAgo(months: number, now = new Date()): string {
  return format(new Date(now.getFullYear(), now.getMonth() - months, now.getDate()))
}

const dayIndex = (date: string): number => Date.parse(`${date}T00:00:00Z`) / DAY_MS
const shift = (date: string, days: number): string =>
  new Date((dayIndex(date) + days) * DAY_MS).toISOString().slice(0, 10)

/** 两端都计入的天数。 */
const spanDays = ({ from, to }: AnalyticsDateRange): number => dayIndex(to) - dayIndex(from) + 1

/** 相隔的整月数，不足一个月的部分舍去（与网页端一致）。 */
export function monthsBetween({ from, to }: AnalyticsDateRange): number {
  const [fy, fm, fd] = from.split('-').map(Number) as [number, number, number]
  const [ty, tm, td] = to.split('-').map(Number) as [number, number, number]
  const months = (ty - fy) * 12 + tm - fm
  return td < fd ? months - 1 : months
}

/** last 为能查到的最后一天：数据分析是昨天，订单是今天。 */
function problemOf(range: AnalyticsDateRange, rule: RangeRule, last: string): string | null {
  if (range.from > last) return `数据只到 ${last}，当天的数据次日才有`
  if (range.from > range.to) return '开始日期晚于结束日期'
  if (rule.pastDays && range.from < shift(last, 1 - rule.pastDays)) {
    return `只能查询 ${shift(last, 1 - rule.pastDays)} 到 ${last} 之间的数据`
  }
  if (rule.minDate && range.from < rule.minDate) return `最早只能从 ${rule.minDate} 开始`
  if (rule.maxDays && spanDays(range) > rule.maxDays) {
    return `日期范围最多 ${rule.maxDays} 天，请缩小范围或分段查询`
  }
  return null
}

interface RangeInput {
  readonly from?: string | undefined
  readonly to?: string | undefined
}

interface RangeOptions {
  readonly defaultDays: number
  /** 订单当天就有；数据分析只到昨天。 */
  readonly includeToday?: boolean
  readonly now?: Date
}

/**
 * 不填 to 或晚于能查到的最后一天时取最后一天；不填 from 时取到 to 为止的 defaultDays 天。
 * 不符合规则时把原因交给模型，由它调整后重试。
 */
export function resolveRange(
  input: RangeInput,
  rule: RangeRule,
  options: RangeOptions
): Result<AnalyticsDateRange> {
  const now = options.now ?? new Date()
  const last = localDay(options.includeToday ? 0 : -1, now)
  const to = input.to && input.to < last ? input.to : last
  const range = { from: input.from ?? shift(to, 1 - options.defaultDays), to }
  const problem = problemOf(range, rule, last)
  return problem ? fail('invalid', `${problem}（今天是 ${localDay(0, now)}）`) : ok(range)
}

/** 月份范围：from 月 1 日到 to 月最后一天，不填时为本月。 */
export function resolveMonths(
  input: RangeInput,
  rule: RangeRule,
  now = new Date()
): Result<AnalyticsDateRange> {
  const toMonth = input.to ?? localDay(0, now).slice(0, 7)
  const fromMonth = input.from ?? toMonth
  const [y, m] = toMonth.split('-').map(Number) as [number, number]
  const range = { from: `${fromMonth}-01`, to: format(new Date(y, m, 0)) }
  if (range.from > range.to) return fail('invalid', '开始月份晚于结束月份')
  if (rule.minDate && range.from < rule.minDate) {
    return fail('invalid', `最早只能从 ${rule.minDate.slice(0, 7)} 开始`)
  }
  if (rule.maxMonths && monthsBetween({ from: range.from, to: `${toMonth}-01` }) > rule.maxMonths) {
    return fail('invalid', `月份最多相隔 ${rule.maxMonths} 个月，请分段查询`)
  }
  return ok(range)
}

/** YYYY-MM-DD 当天本地 0 点的毫秒值（收益统计的起止）。 */
export function localMidnight(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Date(y, m - 1, d).getTime()
}

/** 毫秒值的本地日期与时刻：YYYY-MM-DD HH:mm。 */
export function localTime(ms: number): string {
  const d = new Date(ms)
  return `${format(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}
