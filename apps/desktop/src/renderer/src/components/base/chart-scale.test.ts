import { describe, expect, it } from 'vitest'
import { niceTicks, tooltipStyle } from './chart-scale'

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

describe('悬浮卡片定位', () => {
  it('靠右数据点向左翻转，靠左数据点向右展开，不超出边缘', () => {
    expect(tooltipStyle({ cursorX: 880, containerWidth: 900, tipWidth: 260 })).toEqual({
      left: '608px'
    })
    expect(tooltipStyle({ cursorX: 56, containerWidth: 900, tipWidth: 260 })).toEqual({
      left: '68px'
    })
  })

  it('窄容器下严格钳制在左右留白内', () => {
    expect(tooltipStyle({ cursorX: 160, containerWidth: 300, tipWidth: 240 })).toEqual({
      left: '40px'
    })
    expect(tooltipStyle({ cursorX: 250, containerWidth: 300, tipWidth: 240 })).toEqual({
      left: '52px'
    })
    expect(tooltipStyle({ cursorX: 290, containerWidth: 300, tipWidth: 240 })).toEqual({
      left: '38px'
    })
    expect(tooltipStyle({ cursorX: 50, containerWidth: 300, tipWidth: 240 })).toEqual({
      left: '8px'
    })
    expect(tooltipStyle({ cursorX: 10, containerWidth: 300, tipWidth: 240 })).toEqual({
      left: '22px'
    })
  })

  it('首帧未测量宽度前按左右半区锚定，避免边缘闪断', () => {
    expect(tooltipStyle({ cursorX: 880, containerWidth: 900, tipWidth: 0 })).toEqual({
      right: '32px'
    })
    expect(tooltipStyle({ cursorX: 60, containerWidth: 900, tipWidth: 0 })).toEqual({
      left: '72px'
    })
  })
})
