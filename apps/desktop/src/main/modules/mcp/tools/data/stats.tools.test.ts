import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeCall, runTool } from '../__fixtures__/fake-call'

const values = (v: Record<string, number>) => ({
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
  ...v
})

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 10, 26, 15, 30))
})
afterEach(() => vi.useRealTimers())

describe('stats_overview', () => {
  it('平台关闭首页汇总时说明原因，其他部分照常', async () => {
    const { call } = fakeCall({
      'community:square': { analysis: null },
      'incentive:overview': { monthFund: 120 },
      'listing:counts': { total: 5, types: {}, statuses: { online: 3 } }
    })
    expect(await runTool('stats_overview', {}, call)).toMatchObject({
      kind: 'ok',
      value: {
        today: '2026-11-26',
        dataUntil: '2026-11-25',
        diamonds: null,
        incentiveFundThisMonth: 120,
        items: { total: 5, online: 3 }
      }
    })
  })
})

describe('stats_daily', () => {
  it('不给组件时取全部作品的每日合计，去掉没有合计的指标', async () => {
    const { call, calls } = fakeCall({
      'analytics:day-sums': [{ date: '2026-11-25', values: values({ buys: 3, diamonds: 90 }) }]
    })
    const result = await runTool('stats_daily', {}, call)
    expect(calls).toEqual([
      ['analytics:day-sums', { tab: 'pe', range: { from: '2026-11-19', to: '2026-11-25' } }]
    ])
    expect(result).toMatchObject({
      kind: 'ok',
      value: {
        columns: ['date', 'buys', 'downloads', 'diamonds', 'points', 'dau'],
        rows: [['2026-11-25', 3, 0, 90, 0, 0]]
      }
    })
  })

  it('逐个组件时只把路由认可的字段交给它；合计没有的指标给出说明', async () => {
    const { call, calls } = fakeCall({ 'analytics:days': [] })
    await runTool('stats_daily', { itemIds: ['123'], metrics: ['refundRate'] }, call)
    expect(calls[0]).toEqual([
      'analytics:days',
      { tab: 'pe', range: { from: '2026-11-19', to: '2026-11-25' }, itemIds: ['123'] }
    ])
    expect(await runTool('stats_daily', { metrics: ['refundRate'] }, call)).toMatchObject({
      kind: 'invalid'
    })
  })
})

describe('stats_monthly', () => {
  it('按月分组并合计，参照日为上个月的同一天', async () => {
    const row = (itemId: string, totalDiamonds: number) => ({
      month: '2026-11-01',
      itemId,
      itemName: itemId,
      totalDiamonds,
      sharableFlow: 1,
      developerShare: 2,
      downloads: 3
    })
    const { call, calls } = fakeCall({ 'analytics:months': [row('a', 10), row('b', 5)] })
    const result = await runTool('stats_monthly', {}, call)
    expect(calls[0]?.[1]).toEqual({
      tab: 'pe',
      range: { from: '2026-11-01', to: '2026-11-30' },
      date: '2026-10-26'
    })
    expect(result).toMatchObject({
      kind: 'ok',
      value: {
        months: [
          {
            month: '2026-11',
            totals: { totalDiamonds: 15, sharableFlow: 2, developerShare: 4, downloads: 6 }
          }
        ]
      }
    })
  })
})

describe('stats_refunds', () => {
  it('同一天的退款数只计一次，原因按次数排序', async () => {
    const row = (date: string, reason: string, reasonCount: number) => ({
      date,
      itemId: '1',
      itemName: 'A',
      refunds: 4,
      reason,
      reasonCount
    })
    const { call } = fakeCall({
      'analytics:refunds': [
        row('2026-11-01', '误购', 1),
        row('2026-11-01', '不好玩', 3),
        row('2026-11-02', '误购', 4)
      ]
    })
    expect(await runTool('stats_refunds', {}, call)).toMatchObject({
      kind: 'ok',
      value: {
        totalRefunds: 8,
        items: [
          {
            refunds: 8,
            reasons: [
              { reason: '误购', count: 5 },
              { reason: '不好玩', count: 3 }
            ]
          }
        ]
      }
    })
  })
})

describe('income_orders', () => {
  it('按本地 0 点查询，每日合计，订单里没有玩家 ID', async () => {
    const at = new Date(2026, 10, 20, 12).getTime()
    const order = {
      orderId: 'o1',
      createdAt: at,
      shippedAt: at,
      playerId: '42',
      priceType: 'diamond',
      price: 30,
      amount: 30,
      currency: 'diamond',
      refundStatus: '',
      refundState: 'normal',
      productName: ''
    }
    const { call, calls } = fakeCall({
      'income:orders': { orders: [order], total: 1, totalDiamonds: 30, totalPoints: 0 }
    })
    const result = await runTool('income_orders', { itemId: '123', from: '2026-11-20' }, call)
    expect(calls[0]?.[1]).toEqual({
      kind: 'pe',
      itemId: '123',
      from: new Date(2026, 10, 20).getTime(),
      to: new Date(2026, 10, 26).getTime()
    })
    expect(result).toMatchObject({
      kind: 'ok',
      value: {
        orderCount: 1,
        daily: { rows: [['2026-11-20', 1, 30, 0]] },
        latest: [{ orderId: 'o1', time: '2026-11-20 12:00' }]
      }
    })
    expect(JSON.stringify(result)).not.toContain('playerId')
  })
})
