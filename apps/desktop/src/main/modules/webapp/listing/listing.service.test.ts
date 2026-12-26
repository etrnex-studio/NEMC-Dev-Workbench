import {
  createNemcClient,
  type ListingAccount,
  type ListingDetail,
  type ListingRow,
  type NemcClient
} from '@workbench/nemc-api'
import { createDemoPlatform } from '@workbench/nemc-api/demo'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { detailView } from './listing.detail'
import { loadBriefs } from './listing.briefs'
import {
  feedbackView,
  listingContext,
  priceAdjustView,
  rowsByIds,
  toRowView
} from './listing.service'

const demoClient = () => createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch })

function value<T>(result: Result<T>): T {
  if (!isOk(result)) throw new Error(`${result.kind}: ${result.message}`)
  return result.value
}

const account = { usePriceRank: false, channelPrice: true } as ListingAccount
const priceSetting = {
  rankSwitch: true,
  ranks: [{ price: 60, canDiscount: true, minDiscount: 50 }],
  adjustTipHtml: '<p>提示</p>'
}

/** 只实现被测函数用到的接口。 */
function fakeClient(detail: Partial<ListingDetail>): NemcClient {
  const listing = {
    detail: async () => ok(detail as ListingDetail),
    consts: async () =>
      ok({
        types: { 2: 'AddOn' },
        subTypes: {},
        secondTypes: {},
        labels: {},
        slots: [],
        rarities: {},
        lobbyTags: {},
        bodyTypes: { 41: { slim: '纤细（3像素手臂）' } }
      }),
    account: async () => ok(account),
    priceSetting: async () => ok(priceSetting),
    itemPrice: async () =>
      ok({ priceType: 'diamond', price: 60, priceRank: 0, channelPrice: 80, channelPriceRank: 0 })
  }
  return { listing } as unknown as NemcClient
}

describe('上架管理视图加工', () => {
  it('列表行的下架反馈转成纯文本', () => {
    const row = { id: '1', platformOfflineReasonHtml: '<p>卡顿</p><p>请优化</p>' } as ListingRow
    expect(toRowView(row)).toEqual({ id: '1', platformOfflineReason: '卡顿\n请优化' })
  })

  it('页面初始化与审核意见的确认按钮', async () => {
    const c = demoClient()
    const ctx = value(await listingContext(c, true))
    expect(ctx.demo).toBe(true)
    expect(ctx.submissionQuotas).toEqual([
      { platform: 'pe', pool: 'skin', used: 2, limit: 100 },
      { platform: 'pe', pool: 'nonSkin', used: 3, limit: 20 }
    ])
    // 提审额度接口失败时降级为空数组，不阻断整页初始化
    const degradedClient = {
      ...c,
      listing: {
        ...c.listing,
        submissionQuota: async () => fail('unknown', 'quota unavailable')
      }
    } as NemcClient
    expect(value(await listingContext(degradedClient, true)).submissionQuotas).toEqual([])
    expect(value(await feedbackView(c, '100000000112')).guide).toBe('pack')
    expect(value(await feedbackView(c, '100000000113')).guide).toBe('pricing')
    expect(value(await feedbackView(c, '100000000123')).guide).toBe('suggest')
  })

  it('详情：名称表、档位、图片过滤与 HTML 转文本', async () => {
    const detail = value(
      await detailView(
        fakeClient({
          type: 2,
          subType: 41,
          bodyType: 'slim',
          labels: [],
          lobbyTags: [],
          vipOnly: false,
          price: {
            priceType: 'diamond',
            price: 60,
            priceRank: 0,
            channelPrice: 0,
            channelPriceRank: -100
          },
          infoHtml:
            '<p><em>介绍</em></p><p><img src="https://g79.gdl.netease.com/a.png"></p><script>alert(1)</script>',
          proofImageUrl: 'http://example.com/a.png',
          bannerUrl: '',
          images: [
            { slotId: 5, url: 'data:image/png;base64,AA' },
            { slotId: 7, url: 'data:image/png;base64,AA' }
          ],
          videos: []
        }),
        '1'
      )
    )
    expect(detail.names.type).toBe('AddOn')
    expect(detail.names.bodyType).toBe('纤细（3像素手臂）')
    expect(detail.rank).toEqual({ index: 1, price: 60 })
    expect(detail.info).toBe('介绍')
    expect(detail.infoHtml).toBe(
      '<p><em>介绍</em></p><p><img src="https://g79.gdl.netease.com/a.png"></p>'
    )
    expect(detail.proofImageUrl).toBe('')
    expect(detail.images.map((i) => i.title)).toEqual(['5'])
  })

  it('定价调整：档位版与渠道价', async () => {
    const view = value(await priceAdjustView(fakeClient({}), '1'))
    expect(view).toMatchObject({ rankMode: true, channel: true, tip: '提示' })
  })

  it('rowsByIds 有界并发查询并保持输入顺序', async () => {
    let active = 0
    let peak = 0
    const ids = ['id1', 'id2', 'id3', 'id4', 'id5', 'id6', 'id7']
    const client = {
      listing: {
        list: async ({ keyword }: { keyword: string }) => {
          active += 1
          peak = Math.max(peak, active)
          await new Promise((r) => setTimeout(r, 10))
          active -= 1
          return ok({
            total: 1,
            items: [{ id: keyword, platformOfflineReasonHtml: '' } as ListingRow]
          })
        }
      }
    } as unknown as NemcClient
    const rows = value(await rowsByIds(client, ids))
    expect(rows.map((r) => r.id)).toEqual(ids)
    expect(peak).toBeGreaterThan(1)
    expect(peak).toBeLessThanOrEqual(5)
  })

  it('loadBriefs 提取图标与背景候选图（轮播图、首页推广图、视频封面）并过滤不安全地址', async () => {
    const client = {
      siteConfig: { peItemTypes: async () => ok({ 2: 'AddOn' }) },
      listing: {
        detail: async () =>
          ok({
            name: '轮播测试',
            type: 2,
            status: 'online',
            price: { priceType: 'free' },
            images: [
              { slotId: 1003, url: 'https://g79.gdl.netease.com/c3.png' },
              { slotId: 5, url: 'https://g79.gdl.netease.com/icon.png' },
              { slotId: 1001, url: 'https://g79.gdl.netease.com/c1.png' },
              { slotId: 1002, url: 'http://unsafe.example.com/c2.png' },
              { slotId: 7, url: 'https://g79.gdl.netease.com/vip.png' }
            ],
            bannerUrl: 'https://g79.gdl.netease.com/banner.png',
            videos: [
              { url: '', coverUrl: '', size: 0 },
              {
                url: 'https://g79.gdl.netease.com/v.mp4',
                coverUrl: 'https://g79.gdl.netease.com/vcover.png',
                size: 1024
              }
            ]
          } as unknown as ListingDetail)
      }
    } as unknown as NemcClient
    const briefs = value(await loadBriefs(client, ['100']))
    expect(briefs).toHaveLength(1)
    expect(briefs[0]?.iconUrl).toBe('https://g79.gdl.netease.com/icon.png')
    expect(briefs[0]?.backgroundImages).toEqual([
      { kind: 'slot', slotId: 1001, url: 'https://g79.gdl.netease.com/c1.png' },
      { kind: 'slot', slotId: 1003, url: 'https://g79.gdl.netease.com/c3.png' },
      { kind: 'banner', url: 'https://g79.gdl.netease.com/banner.png' },
      { kind: 'video-cover', index: 1, url: 'https://g79.gdl.netease.com/vcover.png' }
    ])
  })
})
