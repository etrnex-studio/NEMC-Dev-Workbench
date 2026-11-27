/** 活动详情的状态标签与报名按钮规则，与网页端一致（docs/internal/platform/features/incentive-coupons.md §5）。 */
import type { IncentiveActivityView } from '../../../../../shared/dto/incentive'

export type ActivityStatus = 'ended' | 'signUpOpen' | 'publicity' | 'autoJoined' | 'joined'

type Activity = Pick<
  IncentiveActivityView,
  | 'beginAt'
  | 'endAt'
  | 'needsSignUp'
  | 'signUpBeginAt'
  | 'signUpEndAt'
  | 'introduceTime'
  | 'joinState'
  | 'canJoin'
>

const within = (now: number, from: number | null, to: number | null): boolean =>
  from !== null && to !== null && now >= from && now <= to

/** 标题旁与“当前状态”的状态；都不满足时为 null（网页端此时不显示）。 */
export function activityStatus(a: Activity, now: number): ActivityStatus | null {
  if (a.endAt !== null && now > a.endAt) return 'ended'
  if (a.needsSignUp && within(now, a.signUpBeginAt, a.signUpEndAt)) return 'signUpOpen'
  // introduce_time 按网页端的写法直接与毫秒时间比较
  if (a.introduceTime !== 0 && within(now, a.introduceTime, a.endAt)) return 'publicity'
  if (a.joinState === 'auto') return 'autoJoined'
  return a.joinState === 'joined' ? 'joined' : null
}

/**
 * 报名按钮：joined 报名成功、hidden 不显示（活动未开始或已结束）、notStarted / ended 报名未开始或已结束、
 * open 可以报名、ineligible 未达条件、none 没有报名窗口（按钮置灰）。只有 open 可点。
 */
export type SignUpState =
  'joined' | 'hidden' | 'notStarted' | 'ended' | 'open' | 'ineligible' | 'none'

export function signUpState(a: Activity, now: number): SignUpState {
  if (a.joinState !== 'none') return 'joined'
  if (now <= (a.beginAt ?? 0) || now >= (a.endAt ?? 0)) return 'hidden'
  if (a.signUpBeginAt === null) return 'none'
  if (now <= a.signUpBeginAt) return 'notStarted'
  if (now >= (a.signUpEndAt ?? 0)) return 'ended'
  return a.canJoin ? 'open' : 'ineligible'
}

/** 时间节点：已经过去的节点数，至少为 1（网页端第一个节点总是高亮）。 */
export function passedSteps(steps: readonly { at: number }[], now: number): number {
  const passed = steps.filter((s) => now > s.at).length
  return Math.max(1, passed)
}
