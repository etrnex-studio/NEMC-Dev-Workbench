import { isOk, type Result } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { createNemcClient } from '../../client'
import { createDemoPlatform } from '../../demo'
import { INCOME_DEMO_ACCOUNT, INCOME_DEMO_SETTINGS } from './income.demo'
import { toInstructions, toSettlementAccount, toUsageCostVisible } from './income.mapper'
import type { SettlementCell } from './income.types'

const income = () => createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch }).income

function value<T>(result: Result<T>): T {
  if (!isOk(result)) throw new Error(`${result.kind}: ${result.message}`)
  return result.value
}

const DAY = 86_400_000
const today = new Date(new Date().setHours(0, 0, 0, 0)).getTime()

describe('收益管理演示', () => {
  it('账号标记与运营配置：需要同意协议，说明可解析', () => {
    expect(toSettlementAccount(INCOME_DEMO_ACCOUNT)).toMatchObject({
      agreementRequired: true,
      whitelisted: false,
      infoReview: 'none'
    })
    expect(toInstructions(INCOME_DEMO_SETTINGS.income_instruction).settlementHtml).toContain('1000')
    expect(toUsageCostVisible(INCOME_DEMO_SETTINGS.game_usage_setting)).toBe(true)
  })

  it('广告收益：分页、搜索与最近一月暂未计算', async () => {
    const service = income()
    const page = value(
      await service.advIncomes({ start: 0, span: 50, sort: 'month', order: 'DESC' })
    )
    expect(page.total).toBe(24)
    expect(page.items.some((r) => r.cpmValue === null && r.income === null)).toBe(true)
    const found = value(await service.advIncomes({ start: 0, span: 10, itemName: '乙' }))
    expect(found.items.every((r) => r.itemName.includes('乙'))).toBe(true)
  })

  it('收益统计：区间、订单状态与联机大厅筛选，订单事件含空时间', async () => {
    const service = income()
    const range = { from: today - 89 * DAY, to: today }
    const all = value(await service.orders({ kind: 'pe', itemId: '10000002' }, range))
    expect(all.total).toBe(all.orders.length)
    expect(all.orders.length).toBeGreaterThan(30)
    const refunding = value(
      await service.orders({ kind: 'pe', itemId: '10000002' }, { ...range, refundStatus: 309 })
    )
    expect(refunding.orders.every((o) => o.refundStatus === '退款中')).toBe(true)
    const lobby = value(
      await service.orders(
        { kind: 'lobby', itemId: 'demo-lobby-1' },
        { ...range, productName: '礼包' }
      )
    )
    expect(lobby.orders.every((o) => o.productName.includes('礼包'))).toBe(true)
    const order = lobby.orders[0]
    expect(order).toBeDefined()
    const events = value(await service.orderEvents('demo-lobby-1', order?.orderId ?? ''))
    expect(events.at(-1)).toEqual({ name: '退款', at: null })
    expect(events[0]?.at).toBe(order?.createdAt)
  })

  it('收益统计导出为 CSV 文件', async () => {
    const file = value(
      await income().exportOrders(
        { kind: 'pe', itemId: '10000002' },
        { from: today - 30 * DAY, to: today, start: 0 }
      )
    )
    expect(file.fileName).toBe('incomes.csv')
    expect(new TextDecoder().decode(file.bytes)).toContain('订单ID')
  })

  it('收益结算：覆盖各状态，开始结算需要发票，快递单号只能提交一次', async () => {
    const service = income()
    const page = value(await service.settlements({ start: 0, span: 50, order: 'DESC' }))
    const cells = page.items.flatMap((m) => [m.pe, m.pc]).filter((c): c is SettlementCell => !!c)
    const statuses = new Set(cells.map((c) => c.status))
    for (const s of [
      'init',
      'fail',
      'applying',
      'pay_success',
      'pay_fail',
      'need_modify',
      'other'
    ]) {
      expect(statuses.has(s as SettlementCell['status'])).toBe(true)
    }
    expect(page.items.length).toBe(13)
    expect(page.items.some((m) => m.pc === null)).toBe(true)

    const start = cells.find((c) => c.status === 'init' && (c.availableIncome ?? 0) >= 1000)
    expect(start?.invoiceMethod).toBe('individual_owned')
    expect((await service.apply(start?.id ?? '', [])).kind).toBe('rejected')
    const invoice = { name: 'invoice.pdf', url: 'https://demo.invalid/f.pdf', uploadedAt: 1 }
    expect(await service.apply(start?.id ?? '', [invoice])).toEqual({ kind: 'ok', value: null })

    const waiting = cells.find(
      (c) => c.status === 'applying' && !c.expressId && c.invoiceMethod !== 'individual_withhold'
    )
    expect((await service.submitExpress(waiting?.id ?? '', 'SF20261124001')).kind).toBe('ok')
    expect((await service.submitExpress(waiting?.id ?? '', 'SF20261124001')).kind).toBe('rejected')

    const detail = value(await service.settlementDetail(start?.id ?? ''))
    expect(detail.income).toBe(1520)
    expect(
      (
        await service.appeal(start?.id ?? '', {
          reason: 'abnormalFlow',
          detail: '流水与后台不一致，请核对'
        })
      ).kind
    ).toBe('ok')
  })
})
