import { describe, expect, it } from 'vitest'
import { niceTicks } from './chart-scale'

describe('坐标轴刻度', () => {
  it('取 1、2、5 × 10ⁿ 的步长并覆盖最大值', () => {
    expect(niceTicks(0, 87, 4)).toEqual([0, 50, 100])
    expect(niceTicks(0, 1200, 4)).toEqual([0, 500, 1000, 1500])
  })

  it('小数与区间为零的情况', () => {
    expect(niceTicks(0, 0.8, 4)).toEqual([0, 0.2, 0.4, 0.6, 0.8])
    expect(niceTicks(5, 5, 4)).toEqual([5, 6])
  })
})
