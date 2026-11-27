import { createNemcClient } from '@workbench/nemc-api'
import { createDemoPlatform } from '@workbench/nemc-api/demo'
import { isOk, ok } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import type { PromotionApplicationView } from '../../../shared/dto/marketing'
import { fakeGate } from './__fixtures__/gate'
import { createMarketingService } from './marketing.service'
import { createPromotionPageService, latestPerItem } from './promotion.service'

const row = (id: string, itemId: string, appliedAt: number | null) =>
  ({ id, itemId, appliedAt }) as unknown as PromotionApplicationView

describe('推广申请的往期模板', () => {
  it('每个作品只保留申请时间最晚的一条，按时间从新到旧', () => {
    const result = latestPerItem([
      row('a', 'x', 100),
      row('b', 'y', 300),
      row('c', 'x', 200),
      row('d', 'y', null)
    ])
    expect(result.map((r) => r.id)).toEqual(['b', 'c'])
  })

  it('演示账号：同一作品不重复，取最近一次申请的内容', async () => {
    const client = createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch })
    const marketing = createMarketingService(fakeGate(ok({ client, demo: true })))
    const templates = await createPromotionPageService(marketing, () => null).templates('pc')
    expect(isOk(templates)).toBe(true)
    if (!isOk(templates)) return
    const items = templates.value.map((r) => r.itemId)
    expect(items.length).toBeGreaterThan(0)
    expect(new Set(items).size).toBe(items.length)
    const sky = templates.value.find((r) => r.itemName === '天空之城网络服')
    expect(sky?.activityHtml).toContain('冬季版本上线')
  })
})
