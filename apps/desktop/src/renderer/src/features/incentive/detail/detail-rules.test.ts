import { describe, expect, it } from 'vitest'
import { activityStatus, passedSteps, signUpState } from './detail-rules'

const NOW = 1_000_000
const base = {
  beginAt: NOW - 100,
  endAt: NOW + 100,
  needsSignUp: true,
  signUpBeginAt: NOW - 50,
  signUpEndAt: NOW + 50,
  introduceTime: 0,
  joinState: 'none' as const,
  canJoin: true
}

describe('活动状态', () => {
  it('依次判断已结束、开放报名、公示中、参与状态', () => {
    expect(activityStatus({ ...base, endAt: NOW - 1 }, NOW)).toBe('ended')
    expect(activityStatus(base, NOW)).toBe('signUpOpen')
    const closed = { ...base, signUpEndAt: NOW - 10 }
    expect(activityStatus({ ...closed, introduceTime: NOW - 5 }, NOW)).toBe('publicity')
    expect(activityStatus({ ...closed, joinState: 'auto' }, NOW)).toBe('autoJoined')
    expect(activityStatus({ ...closed, joinState: 'joined' }, NOW)).toBe('joined')
    expect(activityStatus(closed, NOW)).toBeNull()
  })
})

describe('报名按钮', () => {
  it('覆盖网页端的六种状态', () => {
    expect(signUpState({ ...base, joinState: 'joined' }, NOW)).toBe('joined')
    expect(signUpState({ ...base, beginAt: NOW + 1 }, NOW)).toBe('hidden')
    expect(signUpState({ ...base, signUpBeginAt: null }, NOW)).toBe('none')
    expect(signUpState({ ...base, signUpBeginAt: NOW + 1 }, NOW)).toBe('notStarted')
    expect(signUpState({ ...base, signUpEndAt: NOW }, NOW)).toBe('ended')
    expect(signUpState(base, NOW)).toBe('open')
    expect(signUpState({ ...base, canJoin: false }, NOW)).toBe('ineligible')
  })
})

describe('时间节点', () => {
  it('已过去的节点数，至少为 1', () => {
    expect(passedSteps([{ at: NOW + 1 }], NOW)).toBe(1)
    expect(passedSteps([{ at: NOW - 2 }, { at: NOW - 1 }, { at: NOW + 1 }], NOW)).toBe(2)
  })
})
