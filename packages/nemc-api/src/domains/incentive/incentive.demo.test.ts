import { isOk, type Result } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { createNemcClient } from '../../client'
import { createDemoPlatform } from '../../demo/index'

const client = () => createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch })

function value<T>(result: Result<T>): T {
  if (!isOk(result)) throw new Error(`${result.kind}: ${result.message}`)
  return result.value
}

describe('活跃激励专区演示数据', () => {
  it('配置、账户与按标签分页的活动', async () => {
    const { incentive } = client()
    const config = value(await incentive.zoneConfig())
    expect(config.tags).toEqual([2, 1, 3, 5, 4, 7])
    expect(value(await incentive.account())).toEqual({ monthFund: 128, agreementRequired: true })
    const past = value(await incentive.activities(7, { start: 0, span: 10 }))
    expect(past.total).toBeGreaterThan(10)
    expect(past.items).toHaveLength(10)
  })

  it('报名后可以提交与取消模组，超过上限时拒绝', async () => {
    const { incentive } = client()
    expect(value(await incentive.activity('IA1')).joinState).toBe('none')
    value(await incentive.signUp('IA1'))
    expect(await incentive.signUp('IA1')).toMatchObject({ kind: 'rejected' })
    expect(value(await incentive.activity('IA1')).joinState).toBe('joined')
    const items = value(
      await incentive.validItems('IA1', { start: 0, span: 10, itemId: '', itemName: '红石' })
    )
    expect(items.items.map((i) => i.itemName)).toEqual(['红石实验室'])
    value(await incentive.submitItems('IA1', 'add', ['demo-item-201', 'demo-item-202']))
    expect(
      await incentive.submitItems('IA1', 'add', ['demo-item-203', 'demo-item-204'])
    ).toMatchObject({ kind: 'rejected' })
    value(await incentive.submitItems('IA1', 'remove', ['demo-item-201']))
    expect(value(await incentive.activity('IA1')).submitted.map((s) => s.itemId)).toEqual([
      'demo-item-202'
    ])
  })

  it('不满足报名条件的活动不能报名；激励历史分页', async () => {
    const { incentive } = client()
    expect(await incentive.signUp('IA5')).toMatchObject({ kind: 'rejected' })
    expect(await incentive.signUp('IA2')).toMatchObject({ kind: 'rejected' })
    const history = value(await incentive.history({ start: 10, span: 10 }))
    expect(history.total).toBe(14)
    expect(history.items).toHaveLength(4)
  })
})
