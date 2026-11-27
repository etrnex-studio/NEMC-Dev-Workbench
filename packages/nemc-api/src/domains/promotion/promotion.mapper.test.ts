import { describe, expect, it } from 'vitest'
import {
  toApplicationBody,
  toEligibility,
  toHotItemBody,
  toPositionDetailPage
} from './promotion.mapper'
import type { PromotionApplicationInput } from './promotion.types'

const input = (patch: Partial<PromotionApplicationInput>): PromotionApplicationInput => ({
  positionId: '3',
  weekStart: 7_000,
  itemId: 'i1',
  itemCategory: 'comp',
  imageUrl: 'https://x.163.com/a.png',
  activity: '活动',
  feature: '玩法',
  update: '更新',
  extra: '',
  specialPromotion: false,
  ...patch
})

const keys = (body: object) => Object.keys(body).sort()
const COMMON = [
  'activity',
  'extra',
  'feature',
  'item_category',
  'item_id',
  'position_id',
  'start_time',
  'start_time_zone',
  'update'
]

describe('推广申请请求体（与网页镜像的字段一致）', () => {
  it('电脑版申请：channel 与推送字段', () => {
    expect(keys(toApplicationBody(input({}), -8))).toEqual(
      [...COMMON, 'channel', 'push_content', 'push_title', 'special_promotion'].sort()
    )
  })

  it('手机版申请：pe_channel，没有推送字段', () => {
    const body = toApplicationBody(input({ positionId: '10', specialPromotion: true }), -8)
    expect(keys(body)).toEqual([...COMMON, 'pe_channel', 'special_promotion'].sort())
    expect(body).toMatchObject({ pe_channel: 'https://x.163.com/a.png', special_promotion: true })
  })

  it('竞拍：第一步内容加 bid', () => {
    const body = toApplicationBody(input({ positionId: '4', bid: 300 }), -8)
    expect(keys(body)).toEqual([...COMMON, 'bid', 'channel'].sort())
    expect(body).toMatchObject({ start_time: 7, bid: 300 })
  })

  it('近期推荐：新服 12，其余 13', () => {
    const hot = {
      kind: 'newGame',
      weekStart: 7_000,
      itemId: 'i',
      extra: '',
      feature: 'f',
      update: 'u'
    }
    expect(toHotItemBody(hot as Parameters<typeof toHotItemBody>[0], -8)).toMatchObject({
      position_id: '12',
      activity: '',
      item_category: 'multi'
    })
  })
})

describe('资格与开票状态', () => {
  it('按周排序，原因原文保留并分类', () => {
    const { weeks } = toEligibility({
      permit: { '1800': 0, '1200': 1, '600': 0 },
      reason: { '600': '开发者近3周内有申请过', '1800': '其他原因' },
      recent_records: { '600': 1 }
    })
    expect(weeks).toEqual([
      {
        weekStart: 600_000,
        permitted: false,
        reason: '开发者近3周内有申请过',
        reasonKind: 'recentApplication',
        recentlyApplied: true
      },
      {
        weekStart: 1_200_000,
        permitted: true,
        reason: '',
        reasonKind: 'other',
        recentlyApplied: false
      },
      {
        weekStart: 1_800_000,
        permitted: false,
        reason: '其他原因',
        reasonKind: 'other',
        recentlyApplied: false
      }
    ])
    const kinds = toEligibility({
      permit: { '1': 0, '2': 0 },
      reason: { '1': '开发者信用分不足', '2': '开发者能力贡献等级不够' }
    }).weeks.map((w) => w.reasonKind)
    expect(kinds).toEqual(['creditScore', 'contribution'])
  })

  it('开票状态为“申请发票”时可以申请，其余原样显示', () => {
    const page = toPositionDetailPage({
      count: 2,
      applications: [
        { application_id: 'a', invoice_status: '申请发票', win: 1 },
        { application_id: 'b', invoice_status: '已申请' }
      ]
    })
    expect(page.items.map((r) => [r.invoiceStatus, r.canApplyInvoice])).toEqual([
      ['申请发票', true],
      ['已申请', false]
    ])
  })
})
