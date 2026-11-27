import { describe, expect, it } from 'vitest'
import { monthGrid } from '../../../components/domain/week-calendar'
import {
  canApply,
  canDetail,
  eligibilityOf,
  hotItemWeekAction,
  isHotItemPeriodStart
} from './calendar-rules'

// 固定一个周二作为“今天”，下面的期望值都按它计算
const today = new Date(2026, 10, 24)
const weeks = monthGrid(2026, 11)

describe('月历网格', () => {
  it('周一开头，6 × 7', () => {
    const grid = monthGrid(2026, 10)
    expect(grid).toHaveLength(6)
    expect(grid.every((w) => w.length === 7)).toBe(true)
    expect(grid[0]?.[0]?.getDay()).toBe(1)
    expect(grid[0]?.[0]?.getDate()).toBe(26)
  })
})

describe('推广位按周规则', () => {
  it('只有包含今天 + 14/21/28 天的周可以申请', () => {
    const applicable = weeks.filter((w) => canApply(w, today)).map((w) => w[0]?.getDate())
    expect(applicable).toEqual([7, 14, 21])
  })

  it('整周早于今天 + 14 天的周可以查看详情，已结束的周也包括在内', () => {
    const lastMonth = monthGrid(2026, 9)
    expect(lastMonth.every((w) => canDetail(w, today))).toBe(true)
    expect(weeks.filter((w) => canDetail(w, today)).map((w) => w[0]?.getDate())).toEqual([30])
  })

  it('按周一 0 点匹配资格，不能参与时带上原因与分类', () => {
    const start = new Date(2026, 11, 7).getTime()
    const list = [
      {
        weekStart: start,
        permitted: false,
        reason: '开发者近3周内有申请过',
        reasonKind: 'recentApplication' as const,
        recentlyApplied: true
      }
    ]
    expect(eligibilityOf(weeks[1] ?? [], list)?.permitted).toBe(false)
    expect(hotItemWeekAction(weeks[1] ?? [], list, today)).toMatchObject({
      blocked: true,
      reason: '开发者近3周内有申请过',
      reasonKind: 'recentApplication'
    })
  })

  it('近期推荐两周一期', () => {
    const list = [
      {
        weekStart: new Date(2026, 11, 7).getTime(),
        permitted: true,
        reason: '',
        reasonKind: 'other' as const,
        recentlyApplied: false
      }
    ]
    expect(weeks.filter((w) => isHotItemPeriodStart(w, list)).map((w) => w[0]?.getDate())).toEqual([
      7, 21, 4
    ])
  })
})
