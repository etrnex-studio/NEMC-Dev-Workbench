import { describe, expect, it } from 'vitest'
import {
  toCandidates,
  toCouponActivities,
  toCouponEffect,
  toCouponPage,
  toCouponTexts,
  toUsagePage,
  toUseBody
} from './coupons.mapper'

describe('作品推广券', () => {
  it('我的推广券与说明文字', () => {
    expect(
      toCouponPage({
        count: 1,
        data: [
          {
            coupon_id: 'c1',
            coupon_name: '推广券',
            coupon_desc: '说明',
            coupon_type: 'month',
            expire_date: 100
          }
        ]
      })
    ).toEqual({
      items: [{ id: 'c1', name: '推广券', description: '说明', type: 'month', expireAt: 100_000 }],
      total: 1
    })
    expect(toCouponTexts({ no_coupon_instruction: '<p>空</p>' })).toEqual({
      emptyHtml: '<p>空</p>',
      instructionHtml: '',
      useInstructionHtml: ''
    })
  })

  it('使用记录带曝光中数量；效果倍数缺失为 null', () => {
    const page = toUsagePage({
      count: 1,
      using_count: 1,
      data: [{ coupon_id: 'p1', item_name: '作品', start_time: 10, have_used_data: 1 }]
    })
    expect(page).toEqual({
      items: [{ id: 'p1', itemName: '作品', startAt: 10_000, hasData: true }],
      total: 1,
      using: 1
    })
    const effect = toCouponEffect({ coupon_id: 'p1', shown_up_rate: 2.4, exposure_quality: '优于' })
    expect(effect).toMatchObject({
      shownUpRate: 2.4,
      clickUpRate: null,
      exposureQuality: '优于',
      exposureLevel: 'better'
    })
    const level = (q: string) => toCouponEffect({ exposure_quality: q }).exposureLevel
    expect([level('劣于'), level('持平'), level('')]).toEqual(['worse', 'neutral', 'neutral'])
  })

  it('候选作品与使用请求体（开始时间换成秒）', () => {
    expect(
      toCandidates({ item: [{ item_id: 'i', item_name: '甲', reject_reason: '未上架' }] })
    ).toEqual([{ itemId: 'i', itemName: '甲', rejectReason: '未上架' }])
    expect(toUseBody({ startAt: 1_700_000_000_999, itemId: 'i', couponIds: ['c1'] })).toEqual({
      start_time: 1_700_000_000,
      promotion_item_id: 'i',
      coupon_ids: ['c1']
    })
  })
})

describe('折扣券活动', () => {
  it('未参与时 apply 为 null；参与模组与报名结果', () => {
    const [open, joined] = toCouponActivities({
      coupon_activities: [
        { activity_id: 'a', min_discount: 5, max_discount: 9.5, effect_type: 'all' },
        {
          activity_id: 'b',
          allow_items: [{ item_id: 'i', item_name: '甲', pri_type: 2, sub_type: 21 }],
          apply: { discount: 8.5, status: 'reviewing' }
        }
      ]
    })
    expect(open).toMatchObject({
      id: 'a',
      minDiscount: 5,
      maxDiscount: 9.5,
      items: [],
      apply: null
    })
    expect(joined?.items[0]).toEqual({ itemId: 'i', itemName: '甲', priType: 2, subType: 21 })
    expect(joined?.apply).toEqual({ discount: 8.5, status: 'reviewing' })
  })
})
