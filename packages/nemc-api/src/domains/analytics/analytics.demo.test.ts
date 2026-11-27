import { isOk, type Result } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { createNemcClient } from '../../client'
import { createDemoPlatform } from '../../demo'
import { dateId, yesterday } from './analytics-data.demo'

const client = () => createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch })

function value<T>(result: Result<T>): T {
  if (!isOk(result)) throw new Error(`${result.kind}: ${result.message}`)
  return result.value
}

const day = (offset: number) => dateId(yesterday() - offset, true)
const last30 = { from: day(29), to: day(0) }

describe('数据分析演示数据', () => {
  it('近 90 天连续、可复现，超出范围的日子没有数据', async () => {
    const { analytics } = client()
    const query = { range: { from: day(120), to: day(0) }, itemIds: ['10000001'] }
    const rows = value(await analytics.days('pe', query))
    expect(rows).toHaveLength(90)
    expect(rows[0]?.date).toBe(day(89))
    expect(value(await client().analytics.days('pe', query))).toEqual(rows)
    expect(rows.some((r) => r.values.refundRate === 0)).toBe(true)
    expect(rows.some((r) => r.values.refundRate > 0)).toBe(true)
  })

  it('Top10、每日汇总、对比项来源', async () => {
    const { analytics } = client()
    const top = value(await analytics.topItems('pe', { metric: 'buys', date: day(30) }))
    expect(top).toHaveLength(10)
    const sums = value(await analytics.daySums('lobby', last30))
    expect(sums).toHaveLength(30)
    expect(sums[0]?.values.buys).toBeGreaterThan(0)
    const adv = value(await analytics.pick('adv', { keyword: '', start: 0, span: 10, scene: true }))
    expect(adv.total).toBe(3)
    const other = value(await analytics.days('pe', { range: last30, itemIds: ['100000000101'] }))
    expect(other).toHaveLength(30)
    expect(other[0]?.itemId).toBe('100000000101')
  })

  it('开发者账号、月度、退款、性能与单组件', async () => {
    const { analytics } = client()
    expect(value(await analytics.days('dape', { range: last30, itemIds: [] }))).toHaveLength(30)
    const months = value(await analytics.months('adv', { range: last30, date: day(30) }))
    expect(months.some((m) => m.advCpm === 0)).toBe(true)
    const refunds = value(await analytics.refunds({ range: last30, itemIds: [] }))
    expect(refunds.length).toBeGreaterThan(0)
    const perf = value(
      await analytics.performance({ range: { from: day(6), to: day(0) }, itemIds: ['10000001'] })
    )
    expect(perf.every((r) => r.itemId === '10000001')).toBe(true)
    const item = value(await analytics.itemDays('10000001', { from: day(6), to: day(0) }))
    expect(item.filter((r) => r.itemId === 'avg')).toHaveLength(7)
    expect(item.find((r) => r.itemId === '10000001')?.pass.buys).not.toBeNull()
  })

  it('作品榜单覆盖升降与新品期数', async () => {
    const { analytics } = client()
    const chart = value(await analytics.rankChart('free', 'mod'))
    expect(chart).toHaveLength(50)
    expect(new Set(chart.map((r) => Math.sign(r.change)))).toEqual(new Set([-1, 0, 1]))
    const hot = value(await analytics.rankHot('map', { start: 0, span: 10 }))
    expect(hot.total).toBe(60)
    expect(hot.items.some((r) => r.lastRank < 0)).toBe(true)
    expect(value(await analytics.rankSearch({ start: 25, span: 25 }))).toHaveLength(25)
    const board = value(await analytics.rankNew('mod', day(3)))
    expect(board.items).toHaveLength(20)
    expect(board.period?.endDate).toBe(day(3))
  })
})
