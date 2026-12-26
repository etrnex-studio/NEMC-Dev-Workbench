import { isOk, type Result } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { createApprovalRegistry } from '../../approval/approval'
import { routeDemoRequest, type DemoRoute } from '../../demo/demo-router'
import { identityDemoRoutes } from '../identity/identity.demo'
import { PLATFORM_API_BASE } from '../../platform'
import { createTransport } from '../../transport/transport'
import { demoId } from './listing-rows.demo'
import { LISTING_DEMO_SETTINGS } from './listing-settings.demo'
import { listingDemo } from './listing.demo'
import { createListingService } from './listing.service'
import type { ListingQuery } from './listing.types'

function value<T>(result: Result<T>): T {
  if (!isOk(result)) throw new Error(`${result.kind}: ${result.message}`)
  return result.value
}

/** 按演示平台的接法组合：账号字段合并进 users/me，配置由 setting/common 应答。 */
function setup() {
  const demo = listingDemo()
  const routes: DemoRoute[] = [
    ...identityDemoRoutes(demo.userInfo),
    {
      method: 'GET',
      path: 'setting/common/',
      handle: ({ query }) => ({ setting: LISTING_DEMO_SETTINGS[query.get('name') ?? ''] ?? {} })
    },
    ...demo.routes
  ]
  const approvals = createApprovalRegistry()
  const transport = createTransport({
    baseUrl: PLATFORM_API_BASE,
    approvals,
    fetch: async (url, init) => {
      const reply = await routeDemoRequest(routes, new URL(url), init)
      return new Response(JSON.stringify(reply.body), { status: 200 })
    }
  })
  const issue = (itemId: string, action: string) =>
    approvals.issue({ channel: 'pe', itemId, action })
  return { listing: createListingService(transport), issue }
}

const query = (patch: Partial<ListingQuery> = {}): ListingQuery => ({
  start: 0,
  span: 50,
  keyword: '',
  statuses: [],
  types: [],
  playPlan: null,
  sort: null,
  ...patch
})

describe('上架管理演示数据', () => {
  it('列表覆盖每个状态，筛选与账号开关可用', async () => {
    const { listing } = setup()
    const rows = value(await listing.list(query())).items
    const statuses = new Set(rows.map((r) => r.status))
    for (const s of ['online', 'accepted', 'rejected', 'reviewing', 'preparing', 'draft'] as const)
      expect(statuses.has(s), s).toBe(true)
    for (const s of ['scheduled', 'selfTest', 'selfTestPreparing', 'onlinePreparing'] as const)
      expect(statuses.has(s), s).toBe(true)
    expect(rows.some((r) => r.demo)).toBe(true)
    const page = value(await listing.list(query({ statuses: ['draft'], types: [2], span: 10 })))
    expect(page.items.every((r) => r.status === 'draft' && r.type === 2)).toBe(true)
    expect(value(await listing.account())).toMatchObject({ canSyncPc: true, weakOfflineRemain: 1 })
    expect(value(await listing.priceSetting()).ranks.length).toBeGreaterThan(0)
    const detail = value(await listing.detail(demoId(101)))
    expect(detail.discounts.length).toBe(1)
    expect(detail.demo?.name).toBe('星露谷物 试玩版')
    expect(value(await listing.submissionQuota())).toEqual([
      { platform: 'pe', pool: 'skin', used: 2, limit: 100 },
      { platform: 'pe', pool: 'nonSkin', used: 3, limit: 20 }
    ])
  })

  it('首次提审增加对应池已用额度，撤销后再次提审不重复计数', async () => {
    const { listing, issue } = setup()
    // demoId(122) 为未提审过的草稿（非皮肤类），apply_review_time 为空
    const id = demoId(122)
    value(
      await listing.applyReview(
        id,
        { text: '', conflict: null, confirmQueue: true },
        issue(id, 'apply_review')
      )
    )
    expect(value(await listing.submissionQuota())).toEqual([
      { platform: 'pe', pool: 'skin', used: 2, limit: 100 },
      { platform: 'pe', pool: 'nonSkin', used: 4, limit: 20 }
    ])
    value(await listing.cancelReview(id, issue(id, 'cancel_review')))
    value(
      await listing.applyReview(
        id,
        { text: '', conflict: null, confirmQueue: true },
        issue(id, 'apply_review')
      )
    )
    expect(value(await listing.submissionQuota())).toEqual([
      { platform: 'pe', pool: 'skin', used: 2, limit: 100 },
      { platform: 'pe', pool: 'nonSkin', used: 4, limit: 20 }
    ])
  })

  it('提审先确认排队，确认后进入审核中；撤销回到待提交', async () => {
    const { listing, issue } = setup()
    const id = demoId(110)
    const input = { text: '', conflict: null }
    expect(
      value(
        await listing.applyReview(id, { ...input, confirmQueue: false }, issue(id, 'apply_review'))
      )
    ).toEqual({
      needConfirm: true,
      queueLength: 30
    })
    expect(
      value(
        await listing.applyReview(id, { ...input, confirmQueue: true }, issue(id, 'apply_review'))
      ).needConfirm
    ).toBe(false)
    value(await listing.cancelReview(id, issue(id, 'cancel_review')))
    const row = value(await listing.list(query({ keyword: id }))).items[0]
    expect(row?.status).toBe('draft')
  })

  it('首次上架提示保证金，免审弱下架消耗当日次数，删除后列表减少', async () => {
    const { listing, issue } = setup()
    const id = demoId(104)
    const online = { at: null, platform: null }
    expect(value(await listing.online(id, online, issue(id, 'online')))).toEqual({
      depositRequired: 50
    })
    expect(value(await listing.online(id, online, issue(id, 'online')))).toEqual({
      depositRequired: null
    })
    value(
      await listing.exemptWeakOffline(
        id,
        { reason: '原因', syncPc: false },
        issue(id, 'exempt_review')
      )
    )
    expect(value(await listing.account()).weakOfflineRemain).toBe(0)
    expect(await listing.copy(demoId(103))).toMatchObject({ code: 'price_type_unavailable' })
    const before = value(await listing.list(query())).total
    value(await listing.remove(demoId(122), issue(demoId(122), 'delete')))
    expect(value(await listing.list(query())).total).toBe(before - 1)
  })

  it('未传外部审批凭证时审核与删除请求不会发出', async () => {
    const { listing } = setup()
    expect(await listing.cancelReview(demoId(107))).toMatchObject({ kind: 'invalid' })
    expect(await listing.remove(demoId(122))).toMatchObject({ kind: 'invalid' })
  })
})
