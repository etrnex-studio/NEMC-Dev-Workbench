import { describe, expect, it } from 'vitest'
import { toComboBody, toComboDetail, unionStep } from './combo/combo.mapper'
import {
  platformTime,
  readTime,
  toResourcesConsts,
  toResourcesSettings,
  toResourcesUser,
  withArrayQuery
} from './context.mapper'
import { toGoodsBody, toGoodsDetail } from './lobby/lobby.mapper'
import { toPersonaBody, toPersonaDetail } from './persona/persona.mapper'

const VOUCHER = { body: '{"url": "n"}', fileType: 'image', sign: 's' }
const SIGNED = { body: '{"url": "n"}', file_type: 'image', sign: 's' }

describe('其他资源：公共映射', () => {
  it('账号字段只取需要的几项，不读取开发者 ID 与银行卡', () => {
    const user = toResourcesUser({
      nickname: '演示',
      official: 1,
      exempt_review_weak_offline_remain: '2',
      remain_urgent_count: 1,
      unlimit_review_limit: true,
      urs: 'secret@example.invalid',
      card_no: '6222000000000000'
    })
    expect(user).toEqual({
      nickname: '演示',
      official: true,
      exemptWeakOfflineRemain: 2,
      remainUrgentCount: 1,
      unlimitReviewLimit: true,
      canSetConflictNotify: false
    })
    expect(JSON.stringify(user)).not.toMatch(/secret|6222/)
  })

  it('常量：去掉 7 号图片槽，定价类型兼容数组与对象两种写法', () => {
    const consts = toResourcesConsts({
      channel: {
        pe: [
          { id: 1, title: '封面', width: 750, height: 400, required: true, version: 1 },
          { id: 7, title: '隐藏槽', width: 1, height: 1 }
        ]
      },
      price_type: { diamond: { title: '钻石', min: 10, max: 5000, step: 10 } },
      special_channel: { pe: { '21': [1] } },
      sub_persona_type: { pe: { '1': [{ id: 101, title: '帽子' }] } },
      pri_persona_type: { pe: [{ id: 1, title: '头部' }] },
      item_rarities: [{ rarity: 2, title: '稀有' }],
      charge_type: { pc: ['mods', { id: 'multiplayer world commodity' }] }
    })
    expect(consts.peChannels.map((c) => c.id)).toEqual([1])
    expect(consts.peChannels[0]).toMatchObject({ required: true, version: '1' })
    expect(consts.priceTypes).toEqual([
      { id: 'diamond', title: '钻石', min: 10, max: 5000, step: 10 }
    ])
    expect(consts.personaChannelIds).toEqual([1])
    expect(consts.personaTypes[0]?.subTypes).toEqual([{ id: 101, title: '帽子' }])
    expect(consts.rarities).toEqual([{ id: 2, title: '稀有' }])
    expect(consts.chargeTypes).toEqual(['mods', 'multiplayer world commodity'])
  })

  it('配置：替换说明链接；自测开关只有 "0" 才关闭', () => {
    const empty = {
      collection_setting: {
        combo_instruction_desc: '看<a href="{{combo_instruction_link}}">这里</a>',
        combo_instruction_link: 'https://example.invalid/combo'
      },
      resource_option_text: {},
      item_price_setting: { resource_combine_pack_min_diamond: '100' },
      resource_common_tips: {},
      resource_upload_instruction: {},
      async_wait_queue_setting: {},
      emerald_close_setting: { enabled: '1' }
    }
    const settings = toResourcesSettings(empty)
    expect(settings.comboIntroHtml).toBe('看<a href="https://example.invalid/combo">这里</a>')
    expect(settings.selfTestEnabled).toBe(true)
    expect(settings.comboMinPrice).toBe(100)
    expect(settings.emeraldClosed).toBe(true)
  })

  it('时间与多选参数', () => {
    expect(readTime(1764000000000)).toBe(1764000000000)
    expect(readTime(null)).toBeNull()
    expect(readTime('2026-12-01 10:00:00')).toBe(new Date(2026, 11, 1, 10).getTime())
    expect(platformTime(new Date(2026, 11, 1, 9, 5).getTime())).toBe('2026-12-01 09:05:00')
    expect(withArrayQuery('a/', 'status', ['init', 'online'])).toBe(
      'a/?status%5B%5D=init&status%5B%5D=online'
    )
  })
})

describe('其他资源：整合包映射', () => {
  const detail = {
    item_name: '演示',
    status: 'init',
    pack_type: 1,
    is_union: true,
    union_status: 1,
    share_token_expire: 1_893_456_000,
    default_discount: [{ discount: 90, vip_discount: 90, begin_at: 0, end_at: 0 }],
    time_limit_discount: [{ discount: 70, begin_at: 1_764_547_200, end_at: 1_765_151_999 }],
    relate_item_list: [{ item_id: 'a', item_name: '甲', urs: 'secret', is_core: true }],
    channel: [{ channel_id: 7, channel_url: 'x' }]
  }

  it('详情：秒转毫秒，资源行不含开发者 ID，合作步骤换算', () => {
    const d = toComboDetail('c1', detail)
    expect(d.packType).toBe(1)
    expect(d.defaultDiscount).toEqual({ percent: 90, beginAt: null, endAt: null })
    expect(d.timeLimitDiscounts[0]).toEqual({
      percent: 70,
      beginAt: 1_764_547_200_000,
      endAt: 1_765_151_999_000
    })
    expect(d.images).toEqual([])
    expect(d.union).toMatchObject({ step: 0, shareTokenExpireAt: 1_893_456_000_000 })
    expect(JSON.stringify(d)).not.toContain('secret')
    expect(unionStep(4, 'reviewing')).toBe(5)
    expect(unionStep(4, 'init')).toBe(4)
  })

  it('保存：以详情为底、删除 pack_type，资源只发 item_id 与 is_core，新上传的文件发凭证', () => {
    const body = toComboBody(
      {
        name: '新名称',
        defaultDiscount: 80,
        timeLimitDiscounts: [{ percent: 60, beginAt: 1_000_000, endAt: 2_000_999 }],
        items: [{ id: 'a', core: true }],
        infoHtml: '<p>x</p>',
        updateSummary: '',
        images: [
          { channelId: 1, url: 'u', required: true, version: '2', voucher: null },
          { channelId: 2, url: 'n', required: false, version: '1', voucher: VOUCHER }
        ],
        video: { url: 'v', size: 3, coverUrl: 'c', videoVoucher: VOUCHER, coverVoucher: null },
        weakOffline: false,
        weakOfflineReason: '忽略'
      },
      detail
    )
    expect(body).not.toHaveProperty('pack_type')
    expect(body).toMatchObject({
      item_name: '新名称',
      is_union: true,
      default_discount: [{ discount: 80, vip_discount: 80, begin_at: 0, end_at: 0 }],
      time_limit_discount: [{ discount: 60, begin_at: 1000, end_at: 2000 }],
      relate_item_list: [{ item_id: 'a', is_core: true }],
      channel: [
        { channel_id: 1, channel_url: 'u', channel_required: true, version: '2' },
        { channel_id: 2, channel_url: SIGNED, channel_required: false, version: '1' }
      ],
      video_info_list: [{ url: SIGNED, size: 3, cover: 'c' }],
      weak_offline_reason: ''
    })
  })
})

describe('其他资源：联机大厅与个性化映射', () => {
  it('商品：缺省定价类型、只发送新上传的图片', () => {
    const d = toGoodsDetail('g', { purchase_scene: [1], slider2: { url: 'u2', title: '轮播图2' } })
    expect(d).toMatchObject({ priceType: 'free', purchaseLimit: -1, purchaseScenes: [1] })
    expect(d.sliders).toEqual([null, { url: 'u2', title: '轮播图2' }, null])
    const body = toGoodsBody({
      ...d,
      cover: null,
      sliders: [null, null, { voucher: VOUCHER, title: '轮播图3' }]
    })
    expect(body).not.toHaveProperty('mall_image')
    expect(body).not.toHaveProperty('slider2')
    expect(body['slider3']).toEqual({ ...SIGNED, title: '轮播图3' })
  })

  it('套装：品级缺失为 null，请求体字段与网页端一致', () => {
    const d = toPersonaDetail('s', { suit_name: '套装', item_ids: ['p1', ''], game_host: 'h' })
    expect(d).toMatchObject({ rarity: null, partIds: ['p1'], gameHost: 'h' })
    expect(Object.keys(toPersonaBody({ ...d, descriptionHtml: '' })).sort()).toEqual(
      [
        'charge_desc',
        'description',
        'dyeing',
        'game_host',
        'icon_url',
        'is_recommend',
        'item_ids',
        'price',
        'price_type',
        'rarity',
        'suit_name'
      ].sort()
    )
  })
})
