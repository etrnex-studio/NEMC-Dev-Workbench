import { describe, expect, it } from 'vitest'
import { monthsBetween, spanDays } from './dates'

const at = (y: number, m: number, d: number): number => new Date(y, m - 1, d).getTime()

describe('日期区间', () => {
  it('整月数与网页端 moment 一致：“近十二个月”算 11 个月，可以通过 12 个月的上限', () => {
    expect(monthsBetween([at(2025, 11, 26), at(2026, 11, 25)])).toBe(11)
    expect(monthsBetween([at(2025, 11, 1), at(2026, 11, 1)])).toBe(12)
    expect(monthsBetween([at(2025, 10, 1), at(2026, 11, 1)])).toBe(13)
    expect(monthsBetween([at(2026, 11, 1), at(2026, 11, 30)])).toBe(0)
  })

  it('天数两端都计入', () => {
    expect(spanDays([at(2026, 11, 1), at(2026, 11, 7)])).toBe(7)
  })
})
