import { isOk, type Result } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { createApprovalRegistry } from '../../approval/approval'
import { createDemoPlatform } from '../../demo'
import { routeDemoRequest } from '../../demo/demo-router'
import { PLATFORM_API_BASE } from '../../platform'
import { createTransport } from '../../transport/transport'
import { resourcesDemoRoutes } from './resources.demo'
import { createResourcesService } from './resources.service'

// 只挂本区的演示路由：完整演示平台中同一路径可能先被其他功能区应答
const ownRoutes = () => {
  const routes = resourcesDemoRoutes()
  return async (url: string, init: RequestInit) => {
    const reply = await routeDemoRequest(routes, new URL(url), init)
    return new Response(JSON.stringify(reply.body), { status: 200 })
  }
}

function setup(isolated = false) {
  const approvals = createApprovalRegistry()
  const transport = createTransport({
    fetch: isolated ? ownRoutes() : createDemoPlatform({ latencyMs: 0 }).fetch,
    baseUrl: PLATFORM_API_BASE,
    approvals
  })
  const issue = (itemId: string, action: string, channel = 'pe') =>
    approvals.issue({ channel, itemId, action })
  return { service: createResourcesService(transport), issue }
}

function value<T>(result: Result<T>): T {
  if (!isOk(result)) throw new Error(`${result.kind}: ${result.message}`)
  return result.value
}

describe('演示平台：整合包', () => {
  it('列表按多选状态筛选并分页', async () => {
    const { combo } = setup().service
    const all = value(await combo.list({ keyword: '', statuses: [], start: 0, span: 10 }))
    expect(all.total).toBeGreaterThan(10)
    expect(all.items).toHaveLength(10)
    const some = value(
      await combo.list({ keyword: '', statuses: ['reviewing', 'online'], start: 0, span: 10 })
    )
    expect(new Set(some.items.map((r) => r.status))).toEqual(new Set(['reviewing', 'online']))
  })

  it('审核类动作必须带凭证；提审先要求确认排队', async () => {
    const { service, issue } = setup()
    const { combo } = service
    const refused = await combo.act({ id: 'demo-combo-5', action: 'online' })
    expect(refused).toMatchObject({ kind: 'invalid' })
    value(
      await combo.act({ id: 'demo-combo-5', action: 'online' }, issue('demo-combo-5', 'online'))
    )
    const first = value(
      await combo.applyReview(
        'demo-combo-1',
        { text: '', confirmQueue: false },
        issue('demo-combo-1', 'apply_review')
      )
    )
    expect(first.needConfirm).toBe(true)
    const second = value(
      await combo.applyReview(
        'demo-combo-1',
        { text: '', confirmQueue: true },
        issue('demo-combo-1', 'apply_review')
      )
    )
    expect(second.needConfirm).toBe(false)
    expect(value(await combo.detail('demo-combo-1')).status).toBe('reviewing')
    expect(value(await combo.detail('demo-combo-5')).status).toBe('online')
  })

  it('新建、保存回读与合作流程', async () => {
    const { combo } = setup().service
    const detail = value(await combo.detail('demo-combo-1'))
    const input = {
      name: '新整合包',
      defaultDiscount: 90,
      timeLimitDiscounts: [],
      items: detail.items.map((i) => ({ id: i.id, core: i.core })),
      infoHtml: '<p>详情</p>',
      updateSummary: '',
      images: [],
      video: null,
      weakOffline: false,
      weakOfflineReason: ''
    }
    const { id } = value(await combo.create(input))
    value(await combo.update(id, { ...input, name: '改名' }))
    expect(value(await combo.detail(id)).name).toBe('改名')
    const link = value(await combo.toUnion(id))
    expect(link.token).not.toBe('')
    value(await combo.ownerUnion(id, 'lock_edit'))
    expect(value(await combo.detail(id)).union?.step).toBe(2)
    value(await combo.partnerItems('demo-combo-13', { token: 't', add: ['demo-pe-7'] }))
    const items = value(await combo.detail('demo-combo-13')).items
    expect(items.some((i) => i.id === 'demo-pe-7')).toBe(true)
  })

  it('添加资源弹窗按类别筛选', async () => {
    const { combo } = setup(true).service
    const maps = value(await combo.peItems({ keyword: '', types: [1], start: 0, span: 10 }))
    expect(maps.items.every((i) => i.typeId === 1)).toBe(true)
    expect(value(await combo.coreModInfo('demo-pe-1')).images.map((i) => i.channelId)).toEqual([1])
  })
})

describe('演示平台：联机大厅商品', () => {
  it('橱窗、库存、状态动作与分类', async () => {
    const { service, issue } = setup()
    const { lobby } = service
    const list = value(await lobby.list({ start: 0, span: 10 }))
    expect(list.items[0]).toMatchObject({ id: 'demo-lobby-1', top: true })
    const stock = value(await lobby.stock('demo-lobby-1'))
    expect(new Set(stock.map((g) => g.status)).size).toBeGreaterThan(8)
    value(
      await lobby.act(
        { lobbyId: 'demo-lobby-1', action: 'reviewing', goodsIds: ['demo-goods-4'] },
        undefined
      )
    )
    value(
      await lobby.act(
        { lobbyId: 'demo-lobby-1', action: 'online', goodsIds: ['demo-goods-7'] },
        issue('demo-lobby-1', 'online')
      )
    )
    const shown = value(await lobby.showWindow('demo-lobby-1')).goods.map((g) => g.id)
    expect(shown).toContain('demo-goods-7')
    const added = value(await lobby.addGroup('demo-lobby-1', '新分类'))
    value(await lobby.sortGroups('demo-lobby-1', [added.id, 'g1', 'g2']))
    expect(value(await lobby.groups('demo-lobby-1'))[0]?.name).toBe('新分类')
    value(
      await lobby.scheduleShowWindow(
        'demo-lobby-1',
        new Date(2026, 11, 1, 10).getTime(),
        issue('demo-lobby-1', 'appoint_submit')
      )
    )
    expect(value(await lobby.showWindow('demo-lobby-1')).appointOnlineAt).not.toBeNull()
  })
})

describe('演示平台：个性化皮肤', () => {
  it('筛选、保存、催促与删除', async () => {
    const { service, issue } = setup()
    const { persona } = service
    const reviewing = value(
      await persona.list({ id: '', name: '', status: 'reviewing', start: 0, span: 10 })
    )
    expect(reviewing.items.map((r) => r.remindable)).toEqual([true, false])
    value(
      await persona.act({ id: 'demo-suit-2', action: 'remind' }, issue('demo-suit-2', 'remind'))
    )
    const detail = value(await persona.detail('demo-suit-1'))
    const parts = value(await persona.parts(detail.partIds))
    expect(parts.map((p) => p.subTypeId)).toEqual([101, 201])
    expect(value(await persona.candidates('演示', 101)).map((p) => p.id)).toEqual([
      'demo-part-1',
      'demo-part-5'
    ])
    const saved = value(await persona.save(null, { ...detail, name: '新套装' }))
    expect(saved.id).not.toBe('')
    value(await persona.remove(saved.id, issue(saved.id, 'delete', 'pe_persona')))
    const after = value(
      await persona.list({ id: saved.id, name: '', status: '', start: 0, span: 10 })
    )
    expect(after.total).toBe(0)
  })
})
