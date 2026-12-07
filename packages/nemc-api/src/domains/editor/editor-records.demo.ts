/** 编辑页的演示数据：全部虚构，字段名与平台一致；不含任何人身信息。 */

const DAY = 86_400_000

/** 演示用的占位图：纯色底加尺寸文字，避免引用任何真实素材。 */
function image(width: number, height: number, label: string): string {
  const size = Math.round(Math.min(width, height) / 6)
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<rect width="100%" height="100%" fill="#3c8527"/>` +
    `<text x="50%" y="50%" fill="#ffffff" font-size="${size}" font-family="sans-serif" ` +
    `text-anchor="middle" dominant-baseline="middle">${label}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const pad = (n: number) => String(n).padStart(2, '0')
const dateTime = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:00:00`
}

/** 需要合并进 users/me 的演示字段（新版表单、绑卡、渠道价、冲突检测等）。 */
export const EDITOR_DEMO_USER = {
  can_sync_pc: true,
  is_official: false,
  card_no: 'bound',
  is_unirealname: false,
  review: 'passed',
  prerequisite_switch: true,
  skin_item_forbidden: false,
  ea_item_enable: 1,
  ea_item_cd_days: 30,
  ea_item_cd_timestamp: 0,
  pe_item_tag_limit: false,
  can_set_official_item: false,
  can_office_channel: true,
  use_price_rank: false,
  can_set_conflict_notify: true,
  unlimit_review_limit: true,
  type: 'other_individual'
}

const option = (id: number, title: string, extra: Record<string, unknown> = {}) => ({
  id,
  title,
  ...extra
})

/** 需要合并进 items/mc_consts/ 的演示数据（手机版部分）。 */
export const EDITOR_DEMO_CONSTS = {
  pri_type: {
    pe: [
      option(1, '地图'),
      option(2, 'AddOn'),
      option(3, '材质光影'),
      option(4, '皮肤'),
      option(5, '礼包'),
      option(6, '联机大厅'),
      option(7, '个性化')
    ]
  },
  // 资源包格式与宽高限制是虚构的，用来覆盖多格式、只收非 zip、图片包与不显示资源包几种情况
  sub_type: {
    pe: {
      '1': [
        option(11, '生存', { file_type: 'zip|mcworld' }),
        option(12, '解谜', { file_type: 'mcworld' }),
        option(23, '主城')
      ],
      '2': [option(21, '综合', { mod_version: true }), option(22, '工具', { mod_version: true })],
      '3': [
        option(31, '光影', { video: true, file_type: 'zip|mcpack' }),
        option(32, '材质', { file_type: 'mcpack' })
      ],
      '4': [
        option(41, '普通皮肤', {
          video: false,
          file_type: 'png',
          eqsize: [
            { width: 64, height: 64 },
            { width: 128, height: 128 }
          ],
          body_type: [
            { id: 'normal', title: '标准（4像素手臂）' },
            { id: 'slim', title: '纤细（3像素手臂）' }
          ]
        }),
        option(18, '4D皮肤', {
          video: false,
          file_type: 'zip|png',
          ltsize: { width: 512, height: 512 }
        })
      ],
      '5': [option(51, '道具礼包', { fp_type: '', video: false })],
      '6': [option(61, '休闲', { lobby: true, file_type: 'zip|mcworld' })]
    }
  },
  mod_second_type: {
    '2': [
      option(201, '武器装备'),
      option(202, '物品道具'),
      option(203, '生物'),
      option(204, '建筑方块'),
      option(205, '交通载具'),
      option(206, '功能工具'),
      option(207, '界面优化'),
      option(208, '大型玩法')
    ]
  },
  realms_only_play_type: { '2': [option(209, '山头玩法')] },
  label_type: {
    '1': [option(101, '生存'), option(102, '冒险'), option(103, '建造'), option(104, '战斗')],
    '2': [option(201, '科技'), option(202, '魔法'), option(203, '中式'), option(204, '末日')]
  },
  channel: {
    pe: [
      option(5, '图标', { width: 256, height: 256, required: 1, version: 1 }),
      option(1001, '轮播图1', { width: 1280, height: 720, required: 1, version: 1 }),
      option(1002, '轮播图2', { width: 1280, height: 720, required: 0, version: 1 }),
      option(1003, '轮播图3', { width: 1280, height: 720, required: 0, version: 1 }),
      option(7, '会员角标图', { width: 200, height: 200, required: 0, version: 1 }),
      option(3, '迭代ICON', { width: 256, height: 256, required: 0, version: 2 })
    ]
  },
  special_channel: { pe: { '41': [5, 1001], '18': [5, 1001] } },
  price_type: [
    { id: 'diamond', title: '钻石' },
    { id: 'free', title: '免费' },
    { id: 'nosale', title: '非卖品' },
    { id: 'gift', title: '承接礼包' }
  ],
  item_rarities: [
    { rarity: 1, name: 'ordinary', title: '普通' },
    { rarity: 2, name: 'rare', title: '稀有' },
    { rarity: 3, name: 'epic', title: '史诗' }
  ],
  mod_version: ['1.18', '1.20', '1.22', '1.24'],
  charge_type: { pe: ['worlds'] },
  pri_effect_type: { pe: [] },
  sub_effect_type: { pe: {} },
  lobby_tags: [
    { id: 1, title: '休闲' },
    { id: 2, title: '生存' },
    { id: 3, title: '竞技模式' },
    { id: 4, title: '角色扮演' }
  ],
  item_tag_limit: 2
}

const json = (value: unknown) => JSON.stringify(value)

/** 编辑页读取的运营配置（setting/common/?name=），需要合并进站点配置的演示数据。 */
export function editorDemoSettings(now = Date.now()): Record<string, Record<string, unknown>> {
  const release = Math.floor((now + 15 * DAY) / 1000)
  return {
    async_wait_queue_setting: {
      queue_too_long_notify: '当前机审排队 {{queue_length}} 个组件，处理需要较长时间，是否继续？'
    },
    resource_option_text: {
      original_works: '<p>非原创作品需要上传搬运授权或合作证明的截图，审核会核对授权范围。</p>',
      update_summary: '<p>更新纪要会展示在游戏内的资源详情页，请简要说明本次更新。</p>',
      resource_lobby_desc: '<p>联机大厅的房间人数与玩法设置请在网页端填写。</p>',
      modAPI_options: json({
        '1.18': '1.18',
        '1.20': '1.20',
        '1.22': '1.22（推荐）',
        '1.24': '1.24'
      })
    },
    resource_common_tips: {
      editImg_tip: '图片会展示在资源中心与详情页，请使用清晰的实机画面。',
      banner_pic_tip: '轮播推广图用于资源中心首页推荐位，选填。',
      uploadVideo_tip: '视频会在详情页自动播放，建议展示核心玩法。',
      mount_call_tip: '开启后玩家可以在游戏内召唤坐骑。',
      modAPI_tip: json({
        desc1: '请选择模组适配的 modAPI 版本。',
        link: '',
        desc2: '新版本发布前只能保存，发布后才能提交审核。',
        desc3: ''
      })
    },
    resource_upload_instruction: {
      instruction: '<p>资源包请压缩为 zip，不超过 2048MB；目录结构见开发者文档。</p>',
      resource_center_banner_instruction: '<p>推广图请勿出现价格、二维码等信息。</p>',
      vedio_desc: '<p>演示说明：视频需为 mp4（H.264），画面 16:9，时长不超过 90 秒。</p>'
    },
    item_price_setting: {
      new_price_rank_switch: '1',
      item_price_rank: json([
        { price: 60, can_use_discount: '1', min_discount: 50 },
        { price: 30, can_use_discount: '1', min_discount: 60 },
        { price: 120, can_use_discount: '0', min_discount: 100 },
        { price: 90, can_use_discount: '1', min_discount: 50 }
      ]),
      price_top_instruction: '<p>钻石定价只能从档位中选择，档位决定可用的折扣下限。</p>',
      price_top_point_instruction: '<p>绿宝石定价已停止新增。</p>',
      price_discount_instruction: '<p>折扣不能低于所选档位的折扣下限。</p>'
    },
    emerald_close_setting: { enabled: '0' },
    collection_setting: { data_manipulate_switch: '1' },
    mod_version_notification: {
      default_version: '1.22',
      release_version: '1.24',
      release_timestamp: release,
      submit_allow_timestamp: release,
      notification:
        '{{release_version}} 将于 {{release_timestamp}} 发布，{{submit_allow_timestamp}} 后才能提交审核。'
    }
  }
}

function onlineAddonPricing(now: number) {
  const at = (days: number) => Math.floor((now + days * DAY) / 1000)
  return {
    price_type: 'diamond',
    price: 60,
    price_rank: 0,
    other_channel_price: 60,
    channel_price_rank: 0,
    discount: [{ discount: 80, vip_discount: 80, begin_at: at(5), end_at: at(12) }],
    discount_activity_status: 'reviewing',
    pe_is_add_play_plan: true,
    play_plan_expire_month: 12,
    play_plan_expire_time: at(200)
  }
}

function onlineAddon(now: number) {
  return {
    item_id: '100000000101',
    item_name: '演示 AddOn：机械工坊',
    item_version: '1.0.3',
    normal_number: '88001',
    status: 'online',
    online_time: dateTime(now - 10 * DAY),
    pri_type: 2,
    sub_type: 21,
    mod_second_type: 206,
    label_type_list: [103, 201],
    is_original: true,
    ...onlineAddonPricing(now),
    info:
      '<p>在世界里搭建自动化工坊：传送带、分拣机与熔炉阵列。</p>' +
      `<p><img src="${image(640, 360, '玩法示意')}"></p><p>支持多人协作。</p>`,
    update_summary: '修复了传送带卡顿的问题',
    res: [
      {
        res_id: 'r101',
        res_name: 'mech_workshop_1.0.3.zip',
        res_url: 'https://demo.invalid/res/r101.zip',
        mc_version: [],
        add_version: true,
        res_info: { size: 18_874_368 }
      }
    ],
    channel: [
      { channel_id: 5, channel_url: image(256, 256, '图标') },
      { channel_id: 1001, channel_url: image(1280, 720, '轮播图1') }
    ],
    banner_pic: image(940, 450, '推广图'),
    tags: [
      { name: '科技', source: 0 },
      { name: '自动化', source: 0 }
    ],
    collection_id: 1,
    collection_name: '演示合集：工业时代',
    guide_list: [{ guide_id: 'g101', status: 'online', title: '新手入门' }],
    mod_version: '1.22',
    mount_call_enabled: false
  }
}

function draftAddon() {
  return {
    item_id: '100000000102',
    item_name: '演示草稿：像素花园',
    status: 'init',
    online_time: '',
    pri_type: 2,
    sub_type: 22,
    label_type_list: [102],
    is_original: false,
    corp_proof_image: '',
    price_type: 'free',
    price: 0,
    price_rank: -4,
    info: '<p>在花园里培育会发光的植物。</p>',
    tags: [{ name: '休闲', source: 0 }],
    mod_version: '1.22'
  }
}

function rejectedShader(now: number) {
  return {
    item_id: '100000000103',
    item_name: '演示光影：晨雾',
    item_version: '2.1.0',
    status: 'reject',
    online_time: dateTime(now - 40 * DAY),
    pri_type: 3,
    sub_type: 31,
    is_original: true,
    price_type: 'free',
    price: 0,
    price_rank: -4,
    info: '<p>柔和的晨雾与体积光。</p>',
    update_summary: '调整雾气浓度',
    res: [{ res_id: 'r103', res_name: 'morning_fog_2.1.0.zip', mc_version: [], add_version: true }],
    channel: [
      { channel_id: 5, channel_url: image(256, 256, '图标') },
      { channel_id: 1001, channel_url: image(1280, 720, '实机截图') }
    ],
    video_info_list: [
      {
        url: 'https://demo.invalid/video/v103.mp4',
        size: 8_388_608,
        cover: image(992, 558, '封面')
      }
    ],
    weak_offline: false
  }
}

/** 详情缺少 dyeing 与 lobby_camps 会让网页端报错，演示数据一律补齐公共字段。 */
const COMMON = {
  normal_number: '',
  vanity_number: '',
  mc_version: [],
  online_platform: ['pe'],
  corp_proof_image: '',
  other_channel_price: 0,
  channel_price_rank: -100,
  discount: [],
  discount_activity_status: '',
  activity_desc: '',
  update_summary: '',
  res: [],
  channel: [],
  video_info_list: [],
  banner_pic: '',
  tags: [],
  prerequisite_items: [],
  pe_is_add_play_plan: false,
  play_plan_expire_month: -1,
  play_plan_expire_time: -1,
  is_domain_server_item: 0,
  main_city: false,
  collection_id: 0,
  collection_name: '',
  vip_only: false,
  dyeing: '',
  dyeing_relation: {},
  lobby_camps: [],
  lobby_tags: [],
  is_joint_activity: false,
  joint_activity_detail: {},
  joint_activity_name: '',
  weak_offline: false,
  weak_offline_reason: '',
  sync_pc_flag: false,
  sync_item_info: null,
  demo_info: null,
  is_ea: 0,
  guide_list: [],
  suit_id: 0,
  dlc_info: null,
  ai_commands: []
}

export type DemoItem = Record<string, unknown>

export function seedItems(now = Date.now()): Map<string, DemoItem> {
  const items = [onlineAddon(now), draftAddon(), rejectedShader(now)]
  return new Map(items.map((i) => [i.item_id, { ...COMMON, ...i }]))
}

export const DEMO_GUIDES: Readonly<Record<string, { title: string; content: string }>> = {
  g101: {
    title: '新手入门',
    content: `<p>第一步：放置工作台。</p><p><img src="${image(480, 270, '步骤示意')}"></p><p>第二步：连接传送带。</p>`
  }
}

export const DEMO_TAGS = ['科技', '自动化', '冒险', '生存', '休闲', '建筑', '魔法', '解谜']

export const DEMO_JOINT = [
  {
    name: 'demo_joint',
    show: '演示联动：方块节',
    instruction: '<p>参与联动的作品需要在详情中加入联动元素。</p>',
    tag: { prop: '道具联动', skin: '皮肤联动' }
  }
]

export const DEMO_COLLECTIONS = [
  { id: 1, name: '演示合集：工业时代' },
  { id: 2, name: '演示合集：花园物语' }
]
