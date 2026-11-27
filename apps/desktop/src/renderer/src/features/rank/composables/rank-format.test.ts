import { describe, expect, it } from 'vitest'
import { defaultPeriodEnd, downloadText, periodOptions, rankMove } from './rank-format'

describe('作品榜单的格式', () => {
  it('下载量分档', () => {
    expect([999, 1_250, 12_500, 76_000, 230_000, 1_250_000].map(downloadText)).toEqual([
      '999',
      '1.3k',
      '1w+',
      '5w+',
      '10w+',
      '100w+'
    ])
  })

  it('热门排名：名次数字变小为上升，没有上一期时显示当前名次', () => {
    expect(rankMove(3, 7)).toEqual({ trend: 'up', n: 4 })
    expect(rankMove(5, 2)).toEqual({ trend: 'down', n: 3 })
    expect(rankMove(4, -1)).toEqual({ trend: 'same', n: 4 })
  })

  it('默认期数：周五 18 点前取上周四，之后取本周四', () => {
    expect(defaultPeriodEnd(new Date(2026, 10, 27, 17, 59))).toBe('2026-11-19')
    expect(defaultPeriodEnd(new Date(2026, 10, 27, 18, 0))).toBe('2026-11-26')
    expect(defaultPeriodEnd(new Date(2026, 10, 29, 9, 0))).toBe('2026-11-26')
  })

  it('期数选项从第 n 期倒数，每期前推 7 天', () => {
    const options = periodOptions({ week: 3, startDate: '2026-11-13', endDate: '2026-11-19' })
    expect(options.map((o) => [o.n, o.value, o.from, o.to])).toEqual([
      [3, '2026-11-19', '11.13', '11.19'],
      [2, '2026-11-12', '11.06', '11.12'],
      [1, '2026-11-05', '10.30', '11.05']
    ])
    expect(periodOptions(null)).toEqual([])
  })
})
