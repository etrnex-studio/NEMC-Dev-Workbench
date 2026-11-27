import { describe, expect, it } from 'vitest'
import {
  toActivityDetail,
  toActivityPage,
  toHistoryPage,
  toIncentiveAccount,
  toItemChangeBody,
  toValidItemPage,
  toZoneConfig
} from './incentive.mapper'

describe('激励专区配置', () => {
  it('只保留可见标签并按权重从大到小，未知标签丢弃', () => {
    const config = toZoneConfig({
      notice_list: [{ text: '公告', url: 'https://example.invalid' }],
      notice_interval: 5,
      banner_list: [{ image_url: 'https://x.163.com/a.png', jump_target: '#/income' }],
      tag_config: [
        { tag_type: 1, tag_visible: 1, tag_weight: 10 },
        { tag_type: 2, tag_visible: 1, tag_weight: 30 },
        { tag_type: 6, tag_visible: 0, tag_weight: 99 },
        { tag_type: 9, tag_visible: 1, tag_weight: 50 }
      ]
    })
    expect(config.tags).toEqual([2, 1])
    expect(config.noticeIntervalSec).toBe(5)
    expect(config.banners[0]).toEqual({
      imageUrl: 'https://x.163.com/a.png',
      jumpTarget: '#/income'
    })
  })

  it('账户只读本月激励金与协议标记，不读人身信息', () => {
    const account = toIncentiveAccount({
      cur_month_incentive_fund: '128.5',
      agreement: { bonus_agreement: 1 },
      phone: '13800000000',
      urs: 'someone'
    })
    expect(account).toEqual({ monthFund: 128.5, agreementRequired: true })
  })
})

describe('激励活动', () => {
  it('列表：秒转毫秒，is_join 为 1 或 2 都算已参与', () => {
    const page = toActivityPage({
      count: 2,
      activity_list: [
        { _id: 'a', activity_name: '甲', is_join: 2, begin_at: 10, end_at: 20, tags: [2, 8] },
        { _id: 'b', activity_name: '乙', is_join: 0 }
      ]
    })
    expect(page.total).toBe(2)
    expect(page.items[0]).toMatchObject({ id: 'a', joined: true, beginAt: 10_000, tags: [2] })
    expect(page.items[1]).toMatchObject({ joined: false, beginAt: null })
  })

  it('详情：参与状态、报名窗口、节点按时间排序', () => {
    const detail = toActivityDetail(
      {
        activity_name: '甲',
        activity_type: 2,
        sign_up_begin_at: 0,
        is_join: 1,
        can_join: true,
        need_submit_item: 1,
        submit_item_max_cnt: 3,
        submit_item_list: [{ item_id: 'x', item_name: '模组', item_price: 30, status: 'reject' }],
        activity_step_time: [
          { step_name: '结束', timestamp: 3000 },
          { step_name: '开始', timestamp: 1000 }
        ]
      },
      'a'
    )
    expect(detail).toMatchObject({
      id: 'a',
      needsSignUp: true,
      signUpBeginAt: null,
      joinState: 'auto',
      needSubmitItem: true,
      submitMax: 3
    })
    expect(detail.steps.map((s) => s.name)).toEqual(['开始', '结束'])
    expect(detail.submitted[0]).toEqual({
      itemId: 'x',
      itemName: '模组',
      price: '30',
      status: 'other'
    })
    expect(toActivityDetail({ is_join: true }, 'b').joinState).toBe('joined')
  })

  it('可报名模组与报名请求体', () => {
    expect(
      toValidItemPage({ count: 1, item: [{ item_id: 'x', item_name: '模组', item_price: 15 }] })
    ).toEqual({ items: [{ itemId: 'x', itemName: '模组', price: '15' }], total: 1 })
    expect(toItemChangeBody('add', ['x'])).toEqual({ add_item_ids: ['x'] })
    expect(toItemChangeBody('remove', ['y'])).toEqual({ del_item_ids: ['y'] })
  })

  it('激励历史：未知状态为 null', () => {
    const page = toHistoryPage({
      count: 2,
      incentive_details: [
        { month: '2026-10', source: '活动', incentive_count: -20, status: 2 },
        { month: '2026-09', incentive_count: 5, status: 8 }
      ]
    })
    expect(page.items).toEqual([
      { month: '2026-10', source: '活动', amount: -20, status: 2 },
      { month: '2026-09', source: '', amount: 5, status: null }
    ])
  })
})
