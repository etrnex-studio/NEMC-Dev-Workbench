import type {
  AnalyticsItemDayRow,
  AnalyticsMetricValues,
  AnalyticsPerfRow
} from '@workbench/nemc-api'
import { describe, expect, it } from 'vitest'
import { toCsv } from './analytics.export'
import { aggregatePerf, aggregateSummary, daysBetween, itemView } from './analytics.service'

const values = (patch: Partial<AnalyticsMetricValues>): AnalyticsMetricValues => ({
  buys: 0,
  downloads: 0,
  diamonds: 0,
  points: 0,
  dau: 0,
  refundRate: 0,
  playtime: 0,
  follows: 0,
  shows: 0,
  fans: 0,
  wishlistAdds: 0,
  wishlistRemoves: 0,
  wishlistPurchases: 0,
  wishlistGifts: 0,
  ...patch
})

const day = (itemId: string, date: string, patch: Partial<AnalyticsMetricValues>) => ({
  date,
  itemId,
  itemName: itemId,
  uploadTime: '',
  advStart: '',
  advEnd: '',
  values: values(patch)
})

const none = { buys: null, dau: null, follows: null, playtime: null, diamonds: null }

describe('数据分析视图', () => {
  it('日期范围逐日展开', () => {
    expect(daysBetween({ from: '2026-02-27', to: '2026-03-01' })).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01'
    ])
  })

  it('数据汇总按资源合计', () => {
    const rows = aggregateSummary([
      day('a', '2026-11-16', { buys: 100, dau: 800 }),
      day('a', '2026-11-17', { buys: 120, dau: 860 }),
      day('b', '2026-11-17', { buys: 5 })
    ])
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ itemId: 'a', buys: 220, dau: 1660 })
  })

  it('性能多模组：平均保留位数与卡顿次数求和', () => {
    const perf = (avgTime: number, count: number): AnalyticsPerfRow => ({
      itemId: '1',
      itemName: '甲',
      date: '2026-11-17',
      fps: 40,
      avgTime,
      count,
      module: 'm',
      funcName: 'f',
      loadTime: 3,
      forecastFps: 55,
      memory: 512.34,
      own: true
    })
    expect(aggregatePerf([perf(0.4, 3), perf(0.45, 4)])).toEqual([
      {
        itemId: '1',
        itemName: '甲',
        loadTime: 3,
        forecastFps: 55,
        avgTime: 0.43,
        memory: 512.3,
        count: 7
      }
    ])
  })

  it('单组件：缺失日期留空，超越比例平均乘 100，日活平均取整', () => {
    const own = (date: string, dau: number, pass: number): AnalyticsItemDayRow => ({
      ...day('1', date, { buys: 10, dau }),
      rating: 4.5,
      pass: { ...none, dau: pass },
      peer: none
    })
    const avg: AnalyticsItemDayRow = {
      ...day('avg', '2026-11-17', {}),
      rating: null,
      pass: none,
      peer: { ...none, dau: 300 }
    }
    const view = itemView([own('2026-11-16', 801, 0.6), own('2026-11-18', 900, 0.7), avg], {
      from: '2026-11-16',
      to: '2026-11-18'
    })
    expect(view.metrics.dau).toEqual({
      total: 851,
      pass: 65,
      own: [801, null, 900],
      peer: [null, 300, null]
    })
    expect(view.metrics.buys.total).toBe(20)
    expect(view.metrics.buys.pass).toBeNull()
    expect(view.rating).toBe(4.5)
    expect(view.rows).toHaveLength(2)
  })

  it('CSV 带 BOM，含逗号的单元格加引号', () => {
    const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(
      toCsv([['名称', (r: { n: string }) => r.n]], [{ n: 'a,b' }])
    )
    expect(text.charCodeAt(0)).toBe(0xfeff)
    expect(text.slice(1).split('\n')).toEqual(['名称', '"a,b"', ''])
  })
})
