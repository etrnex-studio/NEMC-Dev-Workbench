import { describe, expect, it } from 'vitest'
import {
  allowedFor,
  categoryMismatch,
  eligibilityOf,
  isOnlineUpdateTarget,
  type EligibilityInput
} from './eligibility'

/** 把文本键与参数原样拼出来，便于断言用了哪条文本。 */
const t = (key: string, values?: Record<string, unknown>): string =>
  values ? `${key}(${Object.values(values).join(',')})` : key

const draft: EligibilityInput = { mine: true, status: 'draft', category: 1 }
const rule = { allowed: ['draft'] as const, type: 'map' as const }

describe('类别与项目类型', () => {
  it('两者都已知且不一致时才算不一致', () => {
    expect(categoryMismatch('map', 2)).toBe(true)
    expect(categoryMismatch('lobby', 6)).toBe(false)
    expect(categoryMismatch(null, 2)).toBe(false)
    expect(categoryMismatch('addon', null)).toBe(false)
  })
})

describe('能否执行', () => {
  it('账号、类别、状态都满足时可以执行', () => {
    expect(eligibilityOf(draft, rule, t)).toEqual({ ok: true, reason: '' })
  })

  it('类别不一致时写明两边的名称', () => {
    const result = eligibilityOf({ ...draft, category: 2 }, rule, t)
    expect(result.ok).toBe(false)
    expect(result.reason).toBe(
      'projects.platform.categoryMismatch(projects.types.addon,projects.types.map)'
    )
  })

  it('没有对应项目类型的类别显示为其他类别', () => {
    const result = eligibilityOf({ ...draft, category: 7 }, rule, t)
    expect(result.reason).toContain('projects.platform.otherCategory')
  })

  it('不是当前账号的组件优先说明账号；类别未读取到时按状态判断', () => {
    expect(eligibilityOf({ ...draft, mine: false, category: 2 }, rule, t).reason).toBe(
      'projects.platform.notMine'
    )
    expect(eligibilityOf({ ...draft, category: null }, rule, t).ok).toBe(true)
    expect(eligibilityOf({ ...draft, status: 'online' }, rule, t).ok).toBe(false)
  })

  it('推送到平台与推送并自测均允许未提交、未通过与已上架组件；独立审核动作仅允许未提交', () => {
    expect(allowedFor('push')).toEqual(['draft', 'rejected', 'online'])
    expect(allowedFor('pushSelfTest')).toEqual(['draft', 'rejected', 'online'])
    expect(allowedFor('selfTest')).toEqual(['draft'])
    expect(allowedFor('selfTestNoCheck')).toEqual(['draft'])
    expect(allowedFor('applyReview')).toEqual(['draft'])
    expect(
      eligibilityOf(
        { ...draft, status: 'online' },
        { allowed: allowedFor('pushSelfTest'), type: 'map' },
        t
      )
    ).toEqual({ ok: true, reason: '' })
    expect(
      eligibilityOf(
        { ...draft, status: 'reviewing' },
        { allowed: allowedFor('pushSelfTest'), type: 'map' },
        t
      ).ok
    ).toBe(false)
    expect(isOnlineUpdateTarget('online')).toBe(true)
    expect(isOnlineUpdateTarget('draft')).toBe(false)
    expect(isOnlineUpdateTarget('rejected')).toBe(false)
    expect(isOnlineUpdateTarget(null)).toBe(false)
  })
})
