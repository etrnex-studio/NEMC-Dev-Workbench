/** 上架管理演示账号的开关与运营配置；需要由演示平台合并进 users/me 与 setting/common。 */
import { demoId, type RawRow } from './listing-rows.demo'

/** users/me 中上架管理用到的字段（不含人身信息）。 */
export const LISTING_DEMO_USER = {
  can_sync_pc: true,
  can_office_channel: false,
  use_price_rank: false,
  type: 'other_individual',
  unlimit_review_limit: true,
  remain_urgent_count: 2,
  exempt_review_weak_offline_remain: 1,
  can_exempt_perf_review_month_num: 2,
  performance_service_times: 1,
  can_us_rank: true,
  prerequisite_switch: true,
  maintain_items_red_dot: true,
  can_set_conflict_notify: true,
  can_set_official_item: false,
  can_set_dlc: false
} as const

const ranks = [40, 60, 100, 160, 240, 320].map((price) => ({
  price,
  can_use_discount: price >= 100 ? '1' : '0',
  min_discount: 50
}))

/** setting/common 的演示配置，键名与平台一致，文案为虚构。 */
export const LISTING_DEMO_SETTINGS: Readonly<Record<string, Record<string, unknown>>> = {
  async_wait_queue_setting: {
    queue_total_length_notify: '当前机审队列共 {{queue_length}} 个组件，提审后请耐心等待。',
    queue_too_long_notify: '当前机审排队 {{queue_length}} 个组件，处理需要较长时间，是否继续？',
    queue_cancel_notify: '您当前排在第 {{queue_position}} 位，取消后需要重新排队，确定取消吗？'
  },
  resource_option_text: {
    pe_online_notice: '<p>演示说明：开启双端同步的组件上架时会同时上架电脑版基岩版。</p>',
    resource_urgent: '本月还可申请加急 {remain_urgent_count} 次，申请后由后台人员优先处理。',
    operation_management_text: '<p>运营配置用于联机大厅的活动参数，格式说明见 {{link}}。</p>',
    operation_management_link: 'https://mc.163.com/dev/',
    storage_data_sort:
      '<p>添加的 key 会作为联机大厅存储数据的排序字段，自测环境与正式服分别配置。</p>'
  },
  item_price_setting: {
    new_price_rank_switch: '1',
    item_price_rank: JSON.stringify(ranks),
    adjust_price_tip: '<p>快速改价免除审核，调整后 24 小时内不能再次调整。</p>'
  },
  pe_synchronize_pc_instruction: {
    synchronize: '<p>生成后会创建一个电脑版基岩版组件，资源与详情同步自本组件。</p>',
    suitable: '<p>该模组尚未标记为适配电脑版操作，请确认键鼠操作可以正常游玩。</p>'
  },
  resource_upload_instruction: { pack_instruction_link: 'https://mc.163.com/dev/' },
  item_performance_service_apply: { times_per_month: '2' }
}

const svg = (color: string, label: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9" shape-rendering="crispEdges">` +
      `<rect width="16" height="9" fill="${color}"/><rect y="6" width="16" height="3" fill="#3c8527"/>` +
      `<text x="1" y="5" font-size="4" fill="#0e1b0a">${label}</text></svg>`
  )}`

const PALETTE = ['#52a535', '#5b9bff', '#e3a93d', '#b892ff', '#4cc9d4', '#f0716a', '#8a6a4a']

/** 演示组件的图标：按组件 ID 生成的 8×8 方块像素图，256×256 槽位按比例显示。 */
export function demoIcon(id: string): string {
  let seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  const next = (): number => (seed = (seed * 1_103_515_245 + 12_345) >>> 0) / 2 ** 32
  const base = PALETTE[seed % PALETTE.length] ?? '#52a535'
  const cells: string[] = []
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const r = next()
      const shade = r < 0.22 ? '#00000040' : r > 0.84 ? '#ffffff38' : ''
      if (shade) cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${shade}"/>`)
    }
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" shape-rendering="crispEdges">` +
      `<rect width="8" height="8" fill="${base}"/>${cells.join('')}</svg>`
  )}`
}

/** 详情接口在列表字段之外的键（components.md §8.4）；dyeing 与 lobby_camps 缺失会让网页端报错，这里总是给出。 */
export const DETAIL_BASE: RawRow = {
  item_version: '1.0.0',
  normal_number: '',
  vanity_number: '',
  sub_type: 21,
  mod_second_type: 201,
  label_type_list: [101, 201],
  is_original: true,
  corp_proof_image: '',
  other_channel_price: 0,
  channel_price_rank: -100,
  discount: [],
  adv_obtain_num: 0,
  activity_desc: '',
  info: '<p>这是一个演示组件，用于体验工作台的上架管理。</p>',
  update_summary: '',
  res: [{ res_id: 'r1', res_name: 'demo.zip', mc_version: [], add_version: true }],
  channel: [],
  video_info_list: [],
  banner_pic: '',
  tags: [],
  prerequisite_items: [],
  play_plan_expire_month: -1,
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
  weak_offline_reason: '',
  mod_version: '1.22',
  trial_duration: 0,
  rarity: 0
}

const DAY_SECONDS = 86_400

/** 个别组件的详情差异：覆盖折扣、标签、试玩包、图片集、原创证明等分支。 */
export function detailExtras(nowSeconds: number): Readonly<Record<string, RawRow>> {
  return {
    [demoId(101)]: {
      item_version: '2.3.1',
      normal_number: '58201',
      collection_id: 7,
      collection_name: '星露系列',
      play_plan_expire_month: 12,
      tags: [
        { name: '种田', source: 0 },
        { name: '休闲', source: 0 }
      ],
      discount: [
        {
          discount: 80,
          vip_discount: 70,
          begin_at: nowSeconds - 3 * DAY_SECONDS,
          end_at: nowSeconds + 4 * DAY_SECONDS
        }
      ],
      activity_desc: '参与冬季创作活动。',
      update_summary: '新增温室与三种作物，修复存档丢失问题。',
      trial_duration: 2 * DAY_SECONDS + 3600,
      demo_info: {
        demo_id: demoId(201),
        demo_name: '星露谷物 试玩版',
        trial_duration: 1800,
        trial_deadline: nowSeconds + 30 * DAY_SECONDS,
        res: [{ res_name: 'demo-trial.zip', add_version: false }]
      },
      channel: [
        { channel_id: 5, channel_url: demoIcon(demoId(101)) },
        { channel_id: 1001, channel_url: svg('#5b9bff', 'SHOT 1') },
        { channel_id: 1002, channel_url: svg('#e3a93d', 'SHOT 2') }
      ],
      banner_pic: svg('#b892ff', 'BANNER'),
      is_joint_activity: true,
      joint_activity_detail: { show: '演示联动', tag: { 道具联动: '道具联动' } }
    },
    [demoId(110)]: {
      is_original: false,
      corp_proof_image: svg('#4cc9d4', 'PROOF'),
      dyeing_origin: true,
      dyeing_relation: { [demoId(105)]: 2 },
      prerequisite_items: [{ item_id: demoId(122), item_name: '演示 前置模组库' }]
    },
    [demoId(118)]: { anti_cheat_enable: 1, achievement_enabled: 1, lobby_tags: [1, 2] }
  }
}
