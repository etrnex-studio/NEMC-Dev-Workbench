import { isOk, type Result } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { createNemcClient } from '../../client'
import { createDemoPlatform } from '../../demo/index'

const DAY = 86_400_000

const client = () => createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch })

function value<T>(result: Result<T>): T {
  if (!isOk(result)) throw new Error(`${result.kind}: ${result.message}`)
  return result.value
}

/** 至少一周之后的第一个周六零点。 */
function nextSaturday(): number {
  const d = new Date(Date.now() + 8 * DAY)
  d.setHours(0, 0, 0, 0)
  while (d.getDay() !== 6) d.setDate(d.getDate() + 1)
  return d.getTime()
}

describe('作品推广券演示数据', () => {
  it('分页、说明文字与推广效果', async () => {
    const { coupons } = client()
    const first = value(await coupons.coupons({ start: 0, span: 12 }))
    expect(first.total).toBe(15)
    expect(first.items).toHaveLength(12)
    expect(value(await coupons.texts()).instructionHtml).not.toBe('')
    const usages = value(await coupons.usages({ start: 0, span: 10 }))
    expect(usages.using).toBe(1)
    const withData = usages.items.find((u) => u.hasData)
    expect(value(await coupons.effect(withData?.id ?? '')).shownUpRate).not.toBeNull()
  })

  it('搜索作品不影响推广位的内容搜索；使用后扣券并新增记录', async () => {
    const c = client()
    const found = value(await c.coupons.candidates('星空'))
    expect(found).toEqual([
      { itemId: 'demo-item-203', itemName: '星空小屋', rejectReason: '作品未上架' }
    ])
    const promo = await c.promotion.searchContent('pe', {
      start: 0,
      span: 10,
      keyword: '',
      specialPromotion: false
    })
    expect(isOk(promo)).toBe(true)
    const startAt = nextSaturday()
    const input = { startAt, itemId: 'demo-item-201', couponIds: ['CP001', 'CP002'] }
    value(await c.coupons.use(input))
    expect(value(await c.coupons.coupons({ start: 0, span: 12 })).total).toBe(13)
    expect(value(await c.coupons.usages({ start: 0, span: 10 })).items[0]?.itemName).toBe(
      '方块工坊'
    )
    const blocked = { startAt, itemId: 'demo-item-203', couponIds: ['CP003'] }
    expect(await c.coupons.use(blocked)).toMatchObject({ kind: 'rejected' })
  })
})

describe('折扣券活动演示数据', () => {
  it('报名只在折扣区间内成功，且只能报名一次', async () => {
    const { coupons } = client()
    const before = value(await coupons.activities())
    expect(before.map((a) => a.apply?.status ?? 'none')).toEqual([
      'none',
      'reviewing',
      'accept',
      'reject',
      'accept'
    ])
    expect(await coupons.joinActivity('CA1', 9.9)).toMatchObject({ kind: 'rejected' })
    value(await coupons.joinActivity('CA1', 8))
    expect(await coupons.joinActivity('CA1', 8)).toMatchObject({ kind: 'rejected' })
    const after = value(await coupons.activities())
    expect(after[0]?.apply).toEqual({ discount: 8, status: 'reviewing' })
  })
})
