import { isOk, type Result } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { createApprovalRegistry } from '../approval/approval'
import { createNemcClient } from '../client'
import { candidateDates } from '../domains/flash-sale/rules'
import { uploadVoucher } from '../files/filepicker'
import { PROMOTION_SLOTS } from '../domains/promotion/slots'
import type { PromotionApplicationInput } from '../domains/promotion/promotion.types'
import { createDemoPlatform, DEMO_PAY_CODE } from './index'

const clientWithApprovals = () => {
  const approvals = createApprovalRegistry()
  const c = createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch, approvals })
  const issue = (itemId: string, action: string) =>
    approvals.issue({ channel: 'pe', itemId, action })
  return { c, issue }
}

const client = () => clientWithApprovals().c

function value<T>(result: Result<T>): T {
  if (!isOk(result)) throw new Error(`${result.kind}: ${result.message}`)
  return result.value
}

describe('演示平台', () => {
  it('三类红点清除后在全量演示平台同步归零，不再复读', async () => {
    const c = client()
    expect(value(await c.community.redSpots())).toEqual({
      creditPoint: true,
      reviewActivity: true,
      wishlistAnalysis: true
    })

    const notice = value(await c.developer.creditNotice())
    expect(notice).toEqual({ unread: true, version: 3 })
    value(await c.developer.markCreditViewed(notice.version))
    expect(value(await c.developer.creditNotice()).unread).toBe(false)
    expect(value(await c.community.redSpots()).creditPoint).toBe(false)

    value(await c.activities.reviewActivities({ start: 0, span: 10 }))
    expect(value(await c.community.redSpots()).reviewActivity).toBe(false)

    expect(value(await c.analytics.wishlistSpot())).toBe(true)
    value(await c.analytics.clearWishlistSpot())
    expect(value(await c.analytics.wishlistSpot())).toBe(false)
    expect(value(await c.community.redSpots())).toEqual({
      creditPoint: false,
      reviewActivity: false,
      wishlistAnalysis: false
    })
  })

  it('全量演示平台下整合包与数据分析共享路径不被遮蔽', async () => {
    const c = client()
    const maps = value(
      await c.resources.combo.peItems({ keyword: '', types: [1], start: 0, span: 10 })
    )
    expect(maps.items.length).toBeGreaterThan(0)
    expect(maps.items.every((i) => i.typeId === 1)).toBe(true)
    expect(
      value(await c.resources.combo.coreModInfo('demo-pe-1')).images.map((i) => i.channelId)
    ).toEqual([1])
    const picked = value(
      await c.analytics.pick('pe', { keyword: '星海', start: 0, span: 10, scene: false })
    )
    expect(picked.items.some((i) => i.name.includes('星海'))).toBe(true)
  })

  it('身份与未覆盖的接口', async () => {
    const c = client()
    expect(value(await c.identity.me())).toMatchObject({
      kind: 'active',
      account: { nickname: '演示开发者' }
    })
    expect(await c.transport.request({ method: 'GET', path: 'nothing/here' })).toMatchObject({
      kind: 'rejected',
      code: 'demo_unsupported'
    })
  })

  it('推广位：资格、申请、重复确认、我的申请、保证金', async () => {
    const { promotion } = client()
    const weeks = value(await promotion.eligibility('pc', 'apply')).weeks
    const week = weeks.filter((w) => w.permitted).at(-1)
    expect(weeks.some((w) => !w.permitted && w.reason)).toBe(true)
    const item = value(
      await promotion.searchContent('comp', {
        start: 0,
        span: 10,
        keyword: '',
        specialPromotion: false
      })
    ).items[0]
    const input: PromotionApplicationInput = {
      positionId: PROMOTION_SLOTS.wonderfulWorld.applyPositionId,
      weekStart: week?.weekStart ?? 0,
      itemId: item?.itemId ?? '',
      itemCategory: 'comp',
      imageUrl: 'https://demo.invalid/a.png',
      pushTitle: '标题',
      pushContent: '内容',
      extra: '',
      specialPromotion: false
    }
    expect(value(await promotion.submit(input, false))).toEqual({ repeatWarning: false })
    expect(value(await promotion.submit(input, false))).toEqual({ repeatWarning: true })
    // 手机版推广位的素材放在 pe_channel；没有素材时平台提示“请上传banner图片”
    const pe = { ...input, positionId: PROMOTION_SLOTS.resourceCenter.applyPositionId }
    expect(value(await promotion.submit(pe, true))).toEqual({ repeatWarning: false })
    expect(await promotion.submit({ ...pe, imageUrl: '' }, true)).toMatchObject({
      kind: 'rejected',
      message: '请上传banner图片'
    })
    const mine = value(await promotion.myApplications('pc', 'apply', { start: 0, span: 50 }))
    expect(
      mine.items.some((a) => a.itemName === item?.itemName && a.status === 'reviewingFirst')
    ).toBe(true)

    expect(value(await promotion.deposit())).toMatchObject({ amount: 0, refundable: false })
    expect(value(await promotion.payDeposit(500)).billId).not.toBe('')
    expect(value(await promotion.deposit())).toMatchObject({ amount: 500, refundable: true })
    const payable = value(
      await promotion.myApplications('pc', 'auction', { start: 0, span: 50 })
    ).items.find((a) => a.status === 'payable')
    expect(value(await promotion.payAuction(payable?.id ?? '')).billId).not.toBe('')
  })

  it('周末秒杀：名额、作品校验、报名与记录', async () => {
    const { flashSale } = client()
    const dates = candidateDates(new Date())
    const quota = value(await flashSale.quota(dates))
    expect(quota.dailyLimit).toBe(15)
    expect(value(await flashSale.findItem('4630001')).listed).toBe(true)
    expect((await flashSale.findItem('999')).kind).toBe('rejected')
    const input = { itemId: '4630001', date: dates[0] ?? '', quantity: 2000 }
    expect((await flashSale.apply(input)).kind).toBe('ok')
    expect((await flashSale.apply(input)).kind).toBe('rejected')
    expect(value(await flashSale.history())[0]).toMatchObject({
      itemId: '4630001',
      status: 'reviewing'
    })
  })

  it('批量赠送：上传、建单、验证码支付、发货完成、删除', async () => {
    const { files, batchGift } = client()
    const file = value(
      await files.upload(new Blob(['uid,item']), {
        fileType: 'csv',
        secure: false,
        fileName: 'a.csv'
      })
    )
    expect(value(await batchGift.createOrder(file.url))).toEqual({
      totalCount: 3,
      dedupCount: 1,
      estimatedAmount: 480
    })
    const order = value(await batchGift.orders({ status: 'created' }, { start: 0, span: 10 }))
      .items[0]
    const id = order?.id ?? ''
    expect((await batchGift.sendPayCode(id)).kind).toBe('ok')
    expect((await batchGift.pay(id, '000000')).kind).toBe('rejected')
    expect((await batchGift.pay(id, DEMO_PAY_CODE)).kind).toBe('ok')
    expect(value(await batchGift.detail(id)).status).toBe('completed')
    expect((await batchGift.remove(id)).kind).toBe('rejected')
    const template = value(await batchGift.template())
    expect(new TextDecoder().decode(template.bytes)).toContain('玩家uid')
  })
})

describe('演示平台：活动', () => {
  it('折扣特卖：当前活动、候选、报名、撤销', async () => {
    const { activities } = client()
    const activity = value(await activities.currentDiscount())
    const group = activity?.groups[0]
    expect(activity?.type).toBe('sale')
    expect(group).toMatchObject({ moduleId: 'mod-a', minDiscount: 50, maxDiscount: 90 })
    const candidates = value(await activities.discountCandidates(activity?.id ?? '', 'mod-a'))
    expect(candidates.some((c) => c.inAdPlan)).toBe(true)
    const join = {
      activityId: activity?.id ?? '',
      moduleId: 'mod-a',
      itemIds: ['4630001'],
      discount: 80,
      partitionId: 'part-a',
      intro: ''
    }
    expect((await activities.joinDiscount(join)).kind).toBe('ok')
    expect(value(await activities.discountJoined('mod-a'))).toContainEqual(
      expect.objectContaining({ itemId: '4630001', status: 'reviewing', discount: 80 })
    )
    expect((await activities.cancelDiscount(activity?.id ?? '', '4630001')).kind).toBe('ok')
    expect(
      value(await activities.discountJoined('mod-a')).some((i) => i.itemId === '4630001')
    ).toBe(false)
  })

  it('作品活动：列表、外链、详情、上传凭证、提交', async () => {
    const { activities, files } = client()
    const page = value(await activities.reviewActivities({ start: 0, span: 10 }))
    expect(page.items.find((a) => a.id === 'RA3')?.outerLink).toBe('https://example.com/')
    const detail = value(await activities.reviewActivity('RA1'))
    const moduleId = detail.modules[0]?.id ?? ''
    const image = value(
      await files.upload(new Blob(['png']), { fileType: 'image', secure: false, fileName: 'a.png' })
    )
    const voucher = uploadVoucher(image, 'image')
    expect(voucher.sign).not.toBe('')
    expect(voucher.body).toContain('"status": "ok", ')
    const input = { itemId: '4630001', introHtml: '<p>介绍</p>', images: [voucher], video: null }
    expect((await activities.joinReview('RA1', moduleId, input)).kind).toBe('ok')
    expect(value(await activities.reviewJoined('RA1', moduleId))).toEqual([
      { itemName: '星露农场', status: 'reviewing' }
    ])
  })
})

describe('周末秒杀的可报名日期', () => {
  it('只包含第 9 至 22 天之间的周五、周六、周日', () => {
    const dates = candidateDates(new Date(2026, 10, 24))
    expect(dates).toEqual(['20261204', '20261205', '20261206', '20261211', '20261212', '20261213'])
  })
})

describe('演示平台：编辑页与上架管理共用组件', () => {
  it('编辑页新建的组件出现在上架列表里，可以自测与提审', async () => {
    const { c, issue } = clientWithApprovals()
    const saved = await c.transport.request({
      method: 'POST',
      path: 'items/categories/pe/upload',
      body: { item_name: '工作台新建的组件', pri_type: 2 }
    })
    const id = String((value(saved) as { item_id: string }).item_id)
    const query = {
      start: 0,
      span: 50,
      keyword: '工作台新建',
      statuses: [],
      types: [],
      playPlan: null,
      sort: null
    }
    expect(value(await c.listing.list(query)).items.map((r) => r.id)).toEqual([id])
    expect(value(await c.listing.detail(id))).toMatchObject({
      name: '工作台新建的组件',
      status: 'draft'
    })
    value(
      await c.listing.selfTest(
        id,
        { skipCheck: true, confirmQueue: false },
        issue(id, 'self-test-apply')
      )
    )
    expect(value(await c.listing.detail(id)).status).toBe('selfTest')
    value(await c.listing.cancelSelfTest(id, issue(id, 'cancel_self_test')))
    const review = { text: '', confirmQueue: true, conflict: null }
    value(await c.listing.applyReview(id, review, issue(id, 'apply_review')))
    expect(value(await c.listing.detail(id)).status).toBe('reviewing')
  })

  it('已上架组件调用更新接口后转为待提交，可继续自测与提审', async () => {
    const { c, issue } = clientWithApprovals()
    const online = value(
      await c.listing.list({
        start: 0,
        span: 20,
        keyword: '',
        statuses: ['online'],
        types: [],
        playPlan: null,
        sort: null
      })
    ).items[0]
    if (!online) throw new Error('missing online demo item')
    value(
      await c.transport.request({
        method: 'POST',
        path: `items/categories/pe/${online.id}/update`,
        body: { item_name: online.name, pri_type: online.type }
      })
    )
    expect(value(await c.listing.detail(online.id)).status).toBe('draft')
    value(
      await c.listing.selfTest(
        online.id,
        { skipCheck: false, confirmQueue: true },
        issue(online.id, 'self-test-apply')
      )
    )
    expect(value(await c.listing.detail(online.id)).status).toBe('selfTestPreparing')
  })
})
