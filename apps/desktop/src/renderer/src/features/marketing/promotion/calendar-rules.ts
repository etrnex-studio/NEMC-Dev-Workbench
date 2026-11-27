/** 推广位日历的按周规则，与网页端一致（docs/internal/platform/features/promotion.md §2）。 */
import type { PromotionSlotKey, WeekEligibility } from '../../../../../shared/dto/marketing'
import {
  addDays,
  daysBetween,
  sameDay,
  startOfDay,
  weekStartMs,
  type Week
} from '../../../components/domain/week-calendar'

/** 可申请的是包含“今天 + 14 / 21 / 28 天”的三周。 */
const APPLY_OFFSETS = [14, 21, 28]

export function canApply(week: Week, today: Date): boolean {
  return APPLY_OFFSETS.some((n) => week.some((d) => sameDay(d, addDays(today, n))))
}

/** 整周都早于“今天 + 14 天”的周（含已结束的周）可以查看详情。 */
export function canDetail(week: Week, today: Date): boolean {
  const limit = startOfDay(addDays(today, 14)).getTime()
  return week.every((d) => startOfDay(d).getTime() < limit)
}

export function eligibilityOf(
  week: Week,
  list: readonly WeekEligibility[]
): WeekEligibility | undefined {
  const start = weekStartMs(week)
  return list.find((w) => w.weekStart === start)
}

/** 近期推荐两周一期：与资格表中第一个周期相差偶数周的周是一期的开始。 */
export function isHotItemPeriodStart(week: Week, list: readonly WeekEligibility[]): boolean {
  const first = list[0]
  if (!first) return false
  return Math.abs(daysBetween(new Date(first.weekStart), week[0] ?? new Date()) / 7) % 2 === 0
}

function canHotItemDetail(week: Week, list: readonly WeekEligibility[], today: Date): boolean {
  const limit = startOfDay(addDays(today, 14)).getTime()
  return isHotItemPeriodStart(week, list) && week.every((d) => startOfDay(d).getTime() < limit)
}

/** 发烧平台只在每周五至周日展示，周一至周四在日历上置灰。 */
export const isFansDay = (d: Date): boolean => [5, 6, 0].includes(d.getDay())

/** 申请时间段：发烧平台为周五至周日，近期推荐两周一期，其余为一周。 */
export function periodOf(key: PromotionSlotKey, weekStart: number): { from: number; to: number } {
  const start = new Date(weekStart)
  if (key === 'fansPlatform')
    return { from: addDays(start, 4).getTime(), to: addDays(start, 6).getTime() }
  return { from: weekStart, to: addDays(start, key === 'hotItem' ? 13 : 6).getTime() }
}

/** 日历一行右侧的按钮：查看详情、申请或竞拍、不能参与时显示原因。 */
export interface WeekAction {
  readonly key: number
  readonly detail: boolean
  readonly apply: boolean
  readonly blocked: boolean
  /** 平台给出的原因原文；为空时由界面显示默认文案。 */
  readonly reason: string
  /** 原因的分类，网页端改写成短提示的几类由界面显示对应文案。 */
  readonly reasonKind: WeekEligibility['reasonKind']
  readonly recent: boolean
}

export function weekAction(week: Week, list: readonly WeekEligibility[], today: Date): WeekAction {
  const e = eligibilityOf(week, list)
  const open = canApply(week, today)
  const blocked = open && e !== undefined && !e.permitted
  return {
    key: weekStartMs(week),
    detail: canDetail(week, today),
    apply: open && !blocked,
    blocked,
    reason: blocked ? e.reason : '',
    reasonKind: blocked ? e.reasonKind : 'other',
    recent: Boolean(e?.recentlyApplied)
  }
}

/** 近期推荐只看资格表，不受“今天 + 14 天”的限制。 */
export function hotItemWeekAction(
  week: Week,
  list: readonly WeekEligibility[],
  today: Date
): WeekAction {
  const e = eligibilityOf(week, list)
  const blocked = e !== undefined && !e.permitted
  return {
    key: weekStartMs(week),
    detail: canHotItemDetail(week, list, today),
    apply: Boolean(e?.permitted),
    blocked,
    reason: blocked ? e.reason : '',
    reasonKind: blocked ? e.reasonKind : 'other',
    recent: false
  }
}
