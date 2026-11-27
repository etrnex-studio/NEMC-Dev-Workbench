import { describe, expect, it } from 'vitest'
import type { IncomeOrder } from '../../../../../shared/dto/income'
import { dailyTrend, shareTotal, spansYear } from './order-stats'

const order = (patch: Partial<IncomeOrder>): IncomeOrder => ({
  orderId: '',
  createdAt: null,
  shippedAt: null,
  playerId: '',
  priceType: 'diamond',
  price: 30,
  discount: '',
  purchaseLimit: -1,
  shareRate: '',
  amount: 30,
  currency: 'diamond',
  refundStatus: '正常',
  refundState: 'normal',
  shareAmount: null,
  productName: '',
  ...patch
})

describe('收益统计汇总', () => {
  it('跨度满一年不允许查询', () => {
    const from = new Date(2025, 10, 24).getTime()
    expect(spansYear(from, new Date(2026, 10, 23).getTime())).toBe(false)
    expect(spansYear(from, new Date(2026, 10, 24).getTime())).toBe(true)
  })

  it('按下单日汇总钻石与绿宝石，没有订单的日子为 0', () => {
    const from = new Date(2026, 10, 1).getTime()
    const to = new Date(2026, 10, 3).getTime()
    const trend = dailyTrend(
      [
        order({ createdAt: new Date(2026, 10, 1, 9).getTime(), amount: 30 }),
        order({ createdAt: new Date(2026, 10, 1, 20).getTime(), amount: 60 }),
        order({ createdAt: new Date(2026, 10, 3, 8).getTime(), amount: 200, currency: 'emerald' }),
        order({ createdAt: new Date(2026, 9, 31).getTime(), amount: 999 })
      ],
      from,
      to
    )
    expect(trend).toEqual({
      labels: ['11-01', '11-02', '11-03'],
      diamonds: [90, 0, 0],
      points: [0, 0, 200]
    })
  })

  it('按发货时间（表格显示的日期）分日，没有时用下单时间', () => {
    const day = (d: number, h = 12) => new Date(2026, 10, d, h).getTime()
    const trend = dailyTrend(
      [
        order({ createdAt: day(1), shippedAt: day(2), amount: 30 }),
        order({ createdAt: day(3), amount: 60 })
      ],
      new Date(2026, 10, 1).getTime(),
      new Date(2026, 10, 3).getTime()
    )
    expect(trend.diamonds).toEqual([0, 30, 60])
  })

  it('首行有分成比例时合计分成金额', () => {
    expect(shareTotal([order({})])).toBeNull()
    expect(
      shareTotal([order({ shareRate: '70%', shareAmount: 21 }), order({ shareAmount: 42 })])
    ).toBe(63)
  })
})
