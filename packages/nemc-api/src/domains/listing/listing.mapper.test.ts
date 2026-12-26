import { describe, expect, it } from 'vitest'
import { toConsts, toDetail } from './listing-detail.mapper'
import { applyReviewBody, formatMinute, onlineRequest, priceBody } from './listing-request.mapper'
import {
  toAccount,
  toFeedback,
  toListParams,
  toPriceSetting,
  toRow,
  toSubmissionQuotas
} from './listing.mapper'

describe('上架管理映射', () => {
  it('列表行：状态、时间、子行与弱下架字段', () => {
    const row = toRow({
      item_id: '100',
      item_name: '演示',
      pri_type: '2',
      status: 'self_test_prepare',
      create_time: '2026-11-01 10:00:00',
      apply_review_time: '',
      price_type: 'unrestricted_diamond',
      demo_info: { demo_id: '101', demo_name: '试玩' },
      sync_item_info: { weak_offline: true },
      urgent_status: 2,
      exempt_perf_review_state: 'exempt_accept',
      performance_service_status: 0,
      perf_data: { mem_warning: true, mem_size: 512 },
      lobby_config_op_log: [{ self_test_config: '{}', obt_config: '', config_note: '说明' }],
      relate_item_weak_offline: false,
      unknown_field: 'ignored'
    })
    expect(row).toMatchObject({
      type: 2,
      status: 'selfTestPreparing',
      createdAt: new Date('2026-11-01 10:00:00').getTime(),
      submittedAt: null,
      priceType: 'customDiamond',
      priceRank: -100,
      demo: { id: '101', name: '试玩' },
      pcWeakOffline: true,
      urgent: true,
      perfExemptState: 'accepted',
      perfServiceStatus: 1,
      memoryWarning: true,
      memorySize: 512,
      lobbyConfig: { selfTest: '{}', obt: '', note: '说明' },
      relatedPendingOffline: true
    })
    expect(toRow({ status: 'canceling', relate_item_weak_offline: 0 })).toMatchObject({
      status: 'unknown',
      relatedPendingOffline: false,
      demo: null
    })
  })

  it('筛选参数：多选用 __ 连接，空值不发送，false 保留', () => {
    expect(
      toListParams({
        start: 10,
        span: 10,
        keyword: ' ',
        statuses: ['online', 'accepted', 'draft'],
        types: [],
        playPlan: false,
        sort: { key: 'submittedAt', order: 'desc' }
      })
    ).toEqual({
      start: 10,
      span: 10,
      fuzzy_key: undefined,
      status: 'online__accept__init',
      pri_type: undefined,
      pe_is_add_play_plan: 'false',
      sort: 'apply_review_time',
      order: 'DESC'
    })
  })

  it('账号开关不读取人身信息', () => {
    const account = toAccount({
      official: 1,
      unlimit_review_limit: true,
      type: 'other_individual',
      remain_urgent_count: '3',
      urs: 'x',
      card_no: '6222',
      nickname: 'n'
    })
    expect(account).toMatchObject({ official: true, repeatReviewCheck: true, individual: true })
    expect(account.urgentRemain).toBe(3)
    expect(JSON.stringify(account)).not.toMatch(/6222|urs/)
  })

  it('审核意见、定价配置与请求体', () => {
    expect(toFeedback({ feedback: '', rich_feedback: '<p>a</p>', pack_error_code: 41 })).toEqual({
      html: '<p>a</p>',
      rich: true,
      packErrorCode: 41
    })
    const setting = toPriceSetting({
      new_price_rank_switch: '1',
      item_price_rank: '[{"price":60,"can_use_discount":"1","min_discount":50}]'
    })
    expect(setting.ranks).toEqual([{ price: 60, canDiscount: true, minDiscount: 50 }])
    expect(toPriceSetting({ item_price_rank: '{bad' }).ranks).toEqual([])
    expect(
      applyReviewBody({ text: '', confirmQueue: false, conflict: { mode: 2, scopes: [0] } })
    ).toEqual({ apply_review_text: '', is_check_apply: false, conflict_notify: 2 })
    expect(priceBody({ priceType: 'point', price: 200 })).toEqual({
      price_type: 'point',
      price: 200
    })
    const at = new Date(2026, 0, 2, 3, 4, 5).getTime()
    expect(formatMinute(at)).toBe('2026-01-02 03:04:00')
    expect(onlineRequest({ at: null, platform: 'all' })).toEqual({
      action: 'online',
      body: { op_platform: 'all' }
    })
  })

  it('详情：折扣秒转毫秒、试玩包、名称表合并', () => {
    const detail = toDetail({
      item_id: '1',
      discount: [{ discount: 80, vip_discount: 70, begin_at: 10, end_at: 20 }],
      res: [{ res_name: 'a.zip', add_version: true }],
      demo_info: { demo_id: '2', demo_name: '试玩', trial_deadline: 30 },
      dyeing_relation: { '9': 2 },
      channel: [
        { channel_id: 5, channel_url: 'u' },
        { channel_id: 6, channel_url: '' }
      ]
    })
    expect(detail.discounts[0]).toEqual({
      discount: 80,
      vipDiscount: 70,
      beginAt: 10_000,
      endAt: 20_000
    })
    expect(detail.demo?.files).toEqual([{ name: 'a.zip', addVersion: true }])
    expect(detail.demo?.trialDeadline).toBe(30_000)
    expect(detail.dyeingRelation).toEqual([{ id: '9', count: 2 }])
    expect(detail.images).toEqual([{ slotId: 5, url: 'u' }])
    const consts = toConsts({
      sub_type: { pe: { '1': [{ id: 11, title: '生存' }], '2': [{ id: 21, title: '综合' }] } },
      item_rarities: [{ rarity: 1, title: '普通' }]
    })
    expect(consts.subTypes).toEqual({ 11: '生存', 21: '综合' })
    expect(consts.rarities).toEqual({ 1: '普通' })
  })

  it('提审额度：皮肤/非皮肤池规范化、不限制（limit=0）、去重与非法条目过滤', () => {
    expect(
      toSubmissionQuotas({
        quota_list: [
          { platform: 'pe', pool: 'skin', used: 2, limit: 100 },
          { platform: 'pe', pool: 'skin', used: 9, limit: 100 },
          { platform: 'pe', pool: 'non_skin', used: 0, limit: 0 },
          { platform: 'pe', pool: 'custom_pool', used: -3, limit: 10 },
          { platform: 'pe', pool: 'missing_limit', used: 1 },
          { platform: 'pe', pool: 'negative_limit', used: 1, limit: -1 },
          { platform: 'pe', pool: '   ', used: 0, limit: 10 }
        ]
      })
    ).toEqual([
      { platform: 'pe', pool: 'skin', used: 2, limit: 100 },
      { platform: 'pe', pool: 'nonSkin', used: 0, limit: 0 },
      { platform: 'pe', pool: 'custom_pool', used: 0, limit: 10 }
    ])
    expect(toSubmissionQuotas(null)).toEqual([])
  })
})
