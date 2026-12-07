import { describe, expect, it } from 'vitest'
import { toSaveBody } from './editor-body.mapper'
import { toEditorConsts, toEditorSettings, toEditorUser } from './editor-context.mapper'
import { toEditorDetail } from './editor-detail.mapper'
import type { EditorSaveInput } from './editor.types'

describe('编辑页账号开关', () => {
  it('只换算需要的开关，绑卡只保留布尔值', () => {
    const user = toEditorUser({
      can_sync_pc: true,
      card_no: '6222000000000000',
      real_name: '某某',
      mobile: '13800000000',
      is_unirealname: true,
      review: 'reviewing',
      ea_item_enable: 1,
      ea_item_cd_timestamp: 1_800_000_000,
      type: 'other_individual'
    })
    expect(user).toMatchObject({
      canSyncPc: true,
      cardBound: true,
      realnamePending: true,
      eaEnabled: true,
      eaCooldownUntil: 1_800_000_000_000,
      individual: true
    })
    expect(JSON.stringify(user)).not.toMatch(/6222|13800|某某/)
  })

  it('缺少 can_sync_pc 时按旧版处理', () => {
    expect(toEditorUser({}).canSyncPc).toBe(false)
  })
})

describe('mc_consts 与运营配置', () => {
  it('子类别配置、槽位与推荐标签分组', () => {
    const consts = toEditorConsts({
      sub_type: { pe: { '5': [{ id: 51, title: '礼包', fp_type: false, video: false }] } },
      label_type: { '1': [{ id: 101, title: '生存' }], '2': [{ id: 201, title: '科技' }] },
      channel: {
        pe: [
          { id: 5, title: '图标', width: 256, height: 256, required: 1 },
          { id: 3, title: '迭代ICON', width: 256, height: 256, required: 0 }
        ]
      }
    })
    expect(consts.subTypes['5']?.[0]).toMatchObject({
      fpType: false,
      video: false,
      fileType: 'zip',
      fileTypes: ['zip'],
      eqSize: [],
      ltSize: null,
      lobby: false
    })
    expect(consts.playLabels).toEqual([{ id: 101, title: '生存' }])
    expect(consts.channels[0]).toMatchObject({ width: 256, required: true, notEnabled: false })
    expect(consts.channels[1]).toMatchObject({ title: '迭代ICON', notEnabled: true })
  })

  it('资源包格式是以 | 分隔的列表：拆开、小写、去掉前导点，没有有效项时为 zip', () => {
    const consts = toEditorConsts({
      sub_type: {
        pe: {
          '1': [
            { id: 11, file_type: 'zip|McWorld' },
            { id: 12, file_type: ' .mcworld | | ZIP ' },
            { id: 13, file_type: '|' },
            { id: 14 }
          ]
        }
      }
    })
    const list = consts.subTypes['1'] ?? []
    expect(list.map((s) => s.fileTypes)).toEqual([
      ['zip', 'mcworld'],
      ['mcworld', 'zip'],
      ['zip'],
      ['zip']
    ])
    // 原文只用于显示
    expect(list[0]?.fileType).toBe('zip|McWorld')
    expect(list[3]?.fileType).toBe('zip')
  })

  it('fp_type 键存在且为假值时不显示资源包，字符串为通道类型，其余按缺省', () => {
    const consts = toEditorConsts({
      sub_type: {
        pe: {
          '5': [
            { id: 1, fp_type: false },
            { id: 2, fp_type: '' },
            { id: 3, fp_type: null },
            { id: 4, fp_type: 0 },
            { id: 5, fp_type: 'Image' },
            { id: 6 },
            { id: 7, fp_type: 1 }
          ]
        }
      }
    })
    expect(consts.subTypes['5']?.map((s) => s.fpType)).toEqual([
      false,
      false,
      false,
      false,
      'Image',
      null,
      null
    ])
  })

  it('图片包的宽高限制、体型选项与联机大厅标记', () => {
    const consts = toEditorConsts({
      sub_type: {
        pe: {
          '4': [
            {
              id: 41,
              eqsize: [{ width: 64, height: 64 }, { width: '128', height: 128 }, { width: 0 }],
              ltsize: { width: 512, height: 512 },
              gtsize: { width: 16 },
              body_type: [
                { id: 'normal', title: '标准' },
                { id: 1, title: '纤细' },
                { id: '', title: '忽略空项' }
              ]
            }
          ],
          '6': [{ id: 61, lobby: true }]
        }
      }
    })
    expect(consts.subTypes['4']?.[0]).toMatchObject({
      eqSize: [
        { width: 64, height: 64 },
        { width: 128, height: 128 }
      ],
      ltSize: { width: 512, height: 512 },
      // 网页端宽、高都有值才检查
      gtSize: null,
      bodyTypes: [
        { id: 'normal', title: '标准' },
        { id: 1, title: '纤细' }
      ]
    })
    expect(consts.subTypes['6']?.[0]?.lobby).toBe(true)
  })

  it('JSON 字符串配置与时间戳', () => {
    const settings = toEditorSettings({
      async_wait_queue_setting: {},
      resource_option_text: { modAPI_options: '{"1.22":"1.22（推荐）"}' },
      resource_common_tips: { modAPI_tip: 'not json' },
      resource_upload_instruction: {},
      item_price_setting: {
        new_price_rank_switch: '1',
        item_price_rank: '[{"price":60,"can_use_discount":"0","min_discount":50}]'
      },
      emerald_close_setting: { enabled: '1' },
      collection_setting: {},
      mod_version_notification: { release_timestamp: 1_800_000_000 }
    })
    expect(settings.modApiOptions).toEqual([{ version: '1.22', label: '1.22（推荐）' }])
    expect(settings.modApiTip.desc1).toBe('')
    expect(settings.priceRanks).toEqual([{ price: 60, canDiscount: false, minDiscount: 50 }])
    expect(settings).toMatchObject({ priceRankSwitch: true, emeraldOpen: true })
    expect(settings.modVersionReleaseAt).toBe(1_800_000_000_000)
  })
})

describe('详情', () => {
  it('文件地址、折扣秒与联动类型', () => {
    const detail = toEditorDetail(
      {
        item_name: '演示',
        online_time: '2026-11-03 10:00:00',
        video_info_list: [
          { url: { url: 'https://x.163.com/v.mp4' }, cover: 'https://x.163.com/c.png' }
        ],
        discount: [{ discount: 80, begin_at: 100, end_at: 200 }],
        joint_activity_detail: { tag: { prop: '道具联动' } },
        is_joint_activity: '',
        mod_second_type: 0
      },
      '42'
    )
    expect(detail).toMatchObject({
      itemId: '42',
      videoUrl: 'https://x.163.com/v.mp4',
      videoCoverUrl: 'https://x.163.com/c.png',
      jointTags: ['prop'],
      jointActivity: null,
      modSecondType: null
    })
    expect(detail.discounts[0]).toMatchObject({
      beginAt: 100_000,
      endAt: 200_000,
      vipDiscount: null
    })
    expect(detail.onlineTime).not.toBeNull()
    expect(detail.lobbySync).toBe(false)
    expect(toEditorDetail({ is_sync: true }, '42').lobbySync).toBe(true)
    expect(toEditorDetail({ body_type: 'slim' }, '42').bodyType).toBe('slim')
    expect(toEditorDetail({ body_type: 0 }, '42').bodyType).toBe(0)
    expect(toEditorDetail({ body_type: '' }, '42').bodyType).toBeNull()
  })
})

const input = (patch: Partial<EditorSaveInput> = {}): EditorSaveInput => ({
  variant: 'new',
  chargeType: 'worlds',
  permissions: { dlc: false, aiCommands: false },
  name: '演示',
  domainServer: false,
  removeDomainReason: '',
  collection: null,
  officialItem: null,
  original: true,
  proof: null,
  joint: null,
  tags: null,
  prerequisiteId: null,
  activityDesc: '',
  syncPc: false,
  priceType: 'free',
  price: 0,
  priceRank: -4,
  channelPrice: null,
  discounts: [],
  infoHtml: '<p>a</p>',
  guides: [],
  updateSummary: '',
  weakOffline: null,
  priType: 2,
  subType: 21,
  modSecondType: null,
  effects: null,
  labels: [101, 201],
  rarity: null,
  playPlan: null,
  ea: null,
  mountCall: null,
  lobby: null,
  modVersion: '1.22',
  bodyType: null,
  resources: [],
  channels: {},
  banner: { kind: 'keep' },
  video: null,
  ...patch
})

const voucher = { body: '{"url": "u"}', fileType: 'image', sign: 's' }

describe('保存请求体', () => {
  const base = {
    item_id: '42',
    status: 'online',
    dlc_info: { a: 1 },
    tags: [{ name: '旧', source: 0 }],
    inner_appoint_online_time: '',
    corp_proof_image: 'https://x.163.com/p.png',
    channel: [{ channel_id: 5, channel_url: 'https://x.163.com/5.png' }],
    res: [
      { res_id: 'r1', res_name: 'a.zip', res_url: 'old', post_res_url: 'post', cdn_url: 'cdn' }
    ],
    banner_pic: 'https://x.163.com/b.png',
    vip_only: false
  }

  it('只回传编辑表单字段表内的字段；标签未改动时不发送', () => {
    const body = toSaveBody(
      input({
        resources: [{ kind: 'keep', id: 'r1', addVersion: false }],
        channels: { '5': { kind: 'keep' }, '1001': { kind: 'upload', voucher, size: 1 } }
      }),
      base,
      { '5': 1, '1001': 2 }
    )
    expect(body).not.toHaveProperty('status')
    // 新版资源分区没有这些字段（混入模块 2083 的 form）
    for (const key of ['game_type', 'host', 'test_host', 'pc_info', 'pc_pri_type', 'pc_sub_type']) {
      expect(body).not.toHaveProperty(key)
    }
    expect(body).toMatchObject({
      is_ea: 0,
      label_type_list: [101, 201],
      pe_is_add_play_plan: false,
      is_quick_upload: false,
      main_city: false,
      mod_second_type: 0
    })
    expect(body).not.toHaveProperty('play_plan_expire_month')
    expect(body).not.toHaveProperty('dlc_info')
    expect(body).not.toHaveProperty('tags')
    expect(body).not.toHaveProperty('corp_proof_image')
    expect(body).not.toHaveProperty('inner_appoint_online_time')
    expect(body).toMatchObject({
      item_id: '42',
      vip_only: false,
      searchable: false,
      price_rank: -4,
      subject_id: null,
      banner_pic: 'https://x.163.com/b.png'
    })
    expect(body['res']).toEqual([
      {
        res_id: 'r1',
        res_url: 'post',
        res_name: 'a.zip',
        mc_version: [],
        add_version: false,
        cdn_url: 'cdn'
      }
    ])
    expect(body['channel']).toEqual([
      { channel_id: 5, channel_url: 'https://x.163.com/5.png', version: 1 },
      {
        channel_id: 1001,
        channel_url: { body: '{"url": "u"}', file_type: 'image', sign: 's' },
        version: 2
      }
    ])
  })

  it('有关联权限时补齐 dlc_info：主包、副包不为 null，新版未开启时整体复位', () => {
    const off = { dlc_switch: false, dlc_type: 'off', master: null, slave_list: null }
    const on = { dlc_switch: true, dlc_type: 'master', master: { item_id: '1' }, slave_list: null }
    const permissions = { dlc: true, aiCommands: false }
    const save = (dlc: unknown, variant: 'new' | 'legacy') =>
      toSaveBody(input({ permissions, variant }), { ...base, dlc_info: dlc }, {})['dlc_info']
    const empty = { dlc_switch: false, dlc_type: 'off', master: {}, slave_list: [] }
    expect(save(off, 'new')).toEqual(empty)
    expect(save(null, 'new')).toEqual(empty)
    expect(save(on, 'new')).toEqual({ ...on, slave_list: [] })
    expect(save(off, 'legacy')).toEqual(empty)
  })

  it('免费不带折扣；前置模组强制免费；非 AddOn 不带次类别(新)', () => {
    const paid = toSaveBody(
      input({
        priceType: 'diamond',
        price: 60,
        priceRank: 0,
        discounts: [
          {
            discount: 80,
            vipDiscount: null,
            channelDiscount: null,
            channelVipDiscount: null,
            beginAt: 1000,
            endAt: 2000
          }
        ]
      }),
      null,
      {}
    )
    expect(paid['discount']).toEqual([{ discount: 80, begin_at: 1, end_at: 2 }])
    expect(paid).not.toHaveProperty('other_channel_price')
    const prerequisite = toSaveBody(
      input({ priType: 9, priceType: 'diamond', price: 60 }),
      null,
      {}
    )
    expect(prerequisite).toMatchObject({ price_type: 'free', price: 0, sub_type: 21 })
    expect(prerequisite).not.toHaveProperty('discount')
    expect(prerequisite).not.toHaveProperty('mod_second_type')
    expect(toSaveBody(input(), null, {})['mod_second_type']).toBe(0)
  })

  it('非原创带证明图、推广图发地址；标签与新建攻略', () => {
    const body = toSaveBody(
      input({
        original: false,
        proof: { kind: 'upload', voucher, size: 1 },
        banner: { kind: 'upload', voucher, size: 1 },
        tags: ['科技'],
        guides: [{ tempId: 't-1', title: '攻略', contentHtml: '<p>x</p>' }]
      }),
      null,
      {}
    )
    // 证明截图与推广图只发上传响应里的地址（平台对签名对象返回“字符串格式错误”）
    expect(body['corp_proof_image']).toBe('u')
    expect(body['banner_pic']).toBe('u')
    expect(body['tags']).toEqual([{ name: '科技', source: 0 }])
    expect(body['guide_list']).toEqual([
      { guide_id: 't-1', status: 'init', title: '攻略', content: '<p>x</p>' }
    ])
    expect(body).toMatchObject({ charge_type: 'worlds', charge_desc: '演示付费备注' })
  })

  it('双端同步时回传电脑版分区；旧版编辑页不带分区字段', () => {
    const synced = {
      ...base,
      sync_pc_flag: true,
      sync_item_info: {
        item_id: '43',
        status: 'online',
        channel: [{ channel_id: 7, channel_url: 'u', channel_required: true }]
      }
    }
    const body = toSaveBody(input({ syncPc: true }), synced, {})
    expect(body['sync_item_info']).toMatchObject({
      item_id: '43',
      category: 'comp',
      channel: [{ channel_id: 7, channel_url: 'u' }]
    })
    expect(body['sync_item_info']).not.toHaveProperty('status')
    const legacy = toSaveBody(input({ variant: 'legacy' }), base, {})
    expect(legacy).not.toHaveProperty('item_id')
    expect(legacy).not.toHaveProperty('item_version')
  })

  describe('联机大厅与成就', () => {
    const achievement = {
      achievement_enabled: true,
      achievement_configs: [{ res_id: 'a1' }],
      achievement_background_url: 'https://x.163.com/a.png',
      is_lobby_competitive: true,
      lobby_min_num: 2,
      lobby_max_num: 8,
      lobby_tags: [1]
    }

    it('联机大厅的成就开关发整数 1，保留成就配置与联机大厅字段', () => {
      const body = toSaveBody(input({ priType: 6, subType: 61 }), { ...base, ...achievement }, {})
      expect(body).toMatchObject({
        achievement_enabled: 1,
        achievement_configs: [{ res_id: 'a1' }],
        achievement_background_url: 'https://x.163.com/a.png',
        lobby_min_num: 2,
        lobby_tags: [1]
      })
    })

    it('联机大厅关闭成就时发 0 并清空成就配置；新建时同样是整数', () => {
      const off = { ...base, ...achievement, achievement_enabled: false }
      const body = toSaveBody(input({ priType: 6, subType: 61 }), off, {})
      expect(body).toMatchObject({
        achievement_enabled: 0,
        achievement_configs: [],
        achievement_background_url: '',
        lobby_max_num: 8
      })
      const created = toSaveBody(input({ priType: 6, subType: 61 }), null, {})
      expect(created['achievement_enabled']).toBe(0)
      expect(created['anti_cheat_enable']).toBe(0)
    })

    it('已同步联机大厅的地图保留联机大厅字段与成就', () => {
      const synced = { ...base, ...achievement, is_sync: true }
      const body = toSaveBody(input({ priType: 1, subType: 11 }), synced, {})
      expect(body).toMatchObject({
        is_sync: true,
        achievement_enabled: 1,
        is_lobby_competitive: true,
        lobby_min_num: 2
      })
    })

    it('其他类别复位联机大厅字段，成就为 0', () => {
      const body = toSaveBody(input({ priType: 1, subType: 11 }), { ...base, ...achievement }, {})
      expect(body).toMatchObject({
        achievement_enabled: 0,
        achievement_configs: [],
        achievement_background_url: '',
        is_lobby_competitive: false,
        lobby_min_num: 0,
        lobby_max_num: 0,
        lobby_force_max_num: 10,
        lobby_tags: []
      })
    })
  })

  it('新建时带上编辑表单的默认字段', () => {
    const body = toSaveBody(input(), null, {})
    expect(body).toMatchObject({
      item_id: '',
      searchable: true,
      item_update_push: true,
      lobby_force_max_num: 10,
      exchange_currency_type: 'ordinary',
      persona_mtypeid: 0
    })
    expect(body).not.toHaveProperty('demo_info')
  })

  it('联机大厅专属项：界面的值覆盖详情，商业化时档位为 -1 且不带次类别，成就关闭时清空配置', () => {
    const lobby = {
      antiCheat: true,
      commercial: true,
      sync: null,
      achievement: false as const,
      players: { min: 2, max: 4, limit: 6 },
      tags: [3],
      competitive: true
    }
    const detail = {
      ...base,
      achievement_enabled: 1,
      achievement_configs: [{ res_id: 'a1', res_url: 'cfg' }],
      achievement_background_url: 'https://x.163.com/a.png'
    }
    const body = toSaveBody(input({ priType: 6, subType: 61, lobby }), detail, {})
    expect(body).toMatchObject({
      anti_cheat_enable: 1,
      lobby_commercialize: true,
      price_rank: -1,
      lobby_min_num: 2,
      lobby_max_num: 4,
      lobby_force_max_num: 6,
      lobby_tags: [3],
      is_lobby_competitive: true,
      achievement_enabled: 0,
      achievement_configs: [],
      achievement_background_url: ''
    })
    expect(body).not.toHaveProperty('sub_type')
  })

  it('成就开启：上传的配置包按资源包条目发送，底图沿用原地址；没有成就权限时保留详情里的值', () => {
    const detail = {
      ...base,
      achievement_enabled: true,
      achievement_configs: [{ res_id: 'a1', res_name: 'old.zip', res_url: 'cfg' }],
      achievement_background_url: 'https://x.163.com/a.png'
    }
    const lobby = (achievement: NonNullable<EditorSaveInput['lobby']>['achievement']) => ({
      antiCheat: false,
      commercial: false,
      sync: null,
      achievement,
      players: { min: 0, max: 0, limit: 10 },
      tags: [1],
      competitive: false
    })
    const config = { kind: 'upload' as const, voucher, name: 'achieve.zip', addVersion: true }
    const on = toSaveBody(
      input({ priType: 6, subType: 61, lobby: lobby({ config, background: { kind: 'keep' } }) }),
      detail,
      {}
    )
    expect(on).toMatchObject({
      achievement_enabled: 1,
      achievement_configs: [{ res_name: 'achieve.zip', add_version: true }],
      achievement_background_url: 'https://x.163.com/a.png'
    })
    const kept = toSaveBody(input({ priType: 6, subType: 61, lobby: lobby(null) }), detail, {})
    expect(kept).toMatchObject({
      achievement_enabled: 1,
      achievement_configs: [{ res_id: 'a1' }]
    })
  })

  it('皮肤体型：有值时原样保留字符串或整数，隐藏（null）时显式清空旧值', () => {
    const strBody = toSaveBody(input({ priType: 4, subType: 41, bodyType: 'slim' }), null, {})
    expect(strBody['body_type']).toBe('slim')
    const numBody = toSaveBody(input({ priType: 4, subType: 41, bodyType: 0 }), null, {})
    expect(numBody['body_type']).toBe(0)
    const cleared = toSaveBody(
      input({ priType: 2, subType: 21, bodyType: null }),
      { ...base, body_type: 'slim' },
      {}
    )
    expect(cleared['body_type']).toBe('')
  })
})
