/** 上架管理演示数据：每个状态与按钮条件至少一行（components.md §8）；名称与 ID 均为虚构。 */
export type RawRow = Record<string, unknown>

const HOUR = 3_600_000
const DAY = 24 * HOUR
const pad = (n: number): string => String(n).padStart(2, '0')

/** 平台时间字段的格式：YYYY-MM-DD HH:mm:ss（本地时间）。 */
export function stamp(ms: number): string {
  const d = new Date(ms)
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  return `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export const BASE_ROW: RawRow = {
  pri_type: 2,
  rating_level: '',
  sync_pc_flag: false,
  price_type: 'diamond',
  price: 100,
  price_rank: 2,
  is_ea: 0,
  appoint_online_time: null,
  weak_offline: false,
  sync_item_info: null,
  ori_weak_offline: false,
  ori_weak_offline_reason: '',
  can_synchronize_pc: false,
  can_update_pc: false,
  is_suitable_pc: true,
  queue_position: 0,
  urgent_status: 0,
  exempt_perf_review_state: '',
  exempt_perf_review_num: 0,
  performance_service_available: false,
  performance_service_status: 1,
  perf_data: { mem_warning: false, mem_size: 0 },
  demo_info: null,
  relate_item_id: '',
  relate_item_weak_offline: false,
  pe_is_add_play_plan: false,
  lobby_config_op_log: [],
  lobby_sort_key: { self_test: [], obt: [] }
}

interface Seed {
  readonly n: number
  readonly name: string
  readonly status: string
  /** 创建、提审、上架距今的天数；缺省表示没有该时间。 */
  readonly days: readonly [number, number?, number?]
  readonly extra?: RawRow
}

const SEEDS: readonly Seed[] = [
  {
    n: 101,
    name: '星露谷物',
    status: 'online',
    days: [40, 32, 30],
    extra: {
      rating_level: 'A',
      pe_is_add_play_plan: true,
      demo_info: { demo_id: '100000000201', demo_name: '星露谷物 试玩版' },
      performance_service_available: true
    }
  },
  {
    n: 102,
    name: '云端城堡',
    status: 'online',
    days: [3, 2, 0.4],
    extra: {
      pri_type: 1,
      price_type: 'free',
      price: 0,
      price_rank: -4,
      ori_weak_offline: true,
      ori_weak_offline_reason:
        '<p>该地图收到较多玩家反馈存在卡顿问题，已被弱下架。</p><p>请优化后重新提交审核。</p>'
    }
  },
  {
    n: 103,
    name: '柔光材质',
    status: 'online',
    days: [60, 50, 48],
    extra: {
      pri_type: 3,
      price_type: 'point',
      price: 200,
      price_rank: -5,
      exempt_perf_review_state: 'exempt_accept',
      exempt_perf_review_num: 1
    }
  },
  {
    n: 104,
    name: '自动农场',
    status: 'accept',
    days: [9, 5],
    extra: { perf_data: { mem_warning: true, mem_size: 512 }, price: 160, price_rank: 3 }
  },
  { n: 105, name: '夜行者', status: 'accept', days: [20, 4], extra: { weak_offline: true } },
  {
    n: 106,
    name: '双端示例',
    status: 'accept',
    days: [15, 3],
    extra: { sync_pc_flag: true, weak_offline: true, sync_item_info: { weak_offline: false } }
  },
  {
    n: 107,
    name: '雪原探险',
    status: 'reviewing',
    days: [6, 1],
    extra: { pri_type: 1, urgent_status: 1 }
  },
  { n: 108, name: '机械动力', status: 'reviewing', days: [8, 0.5], extra: { queue_position: 3 } },
  { n: 109, name: '魔法学院', status: 'preparing', days: [4, 0.1] },
  {
    n: 110,
    name: '方块工坊',
    status: 'init',
    days: [30, 25, 1],
    extra: { performance_service_available: true }
  },
  {
    n: 111,
    name: '先行版星空',
    status: 'init',
    days: [2],
    extra: { pri_type: 1, is_ea: 1, price_rank: -100 }
  },
  { n: 112, name: '打包示例', status: 'reject', days: [12, 10] },
  { n: 113, name: '定价示例', status: 'reject', days: [14, 11], extra: { pri_type: 3 } },
  {
    n: 114,
    name: '春节活动地图',
    status: 'appoint_online',
    days: [18, 10],
    extra: { pri_type: 1 }
  },
  { n: 115, name: '自测示例', status: 'self_test', days: [5, 2] },
  {
    n: 116,
    name: '排队自测',
    status: 'self_test_prepare',
    days: [3, 0.2],
    extra: { queue_position: 2 }
  },
  { n: 117, name: '上架处理中', status: 'online_preparing', days: [7, 3], extra: { pri_type: 3 } },
  {
    n: 118,
    name: '联机大厅跑酷',
    status: 'online',
    days: [90, 80, 78],
    extra: {
      pri_type: 6,
      price_type: 'free',
      price: 0,
      price_rank: -4,
      performance_service_available: true,
      performance_service_status: 3,
      lobby_config_op_log: [
        { self_test_config: '{"round":3}', obt_config: '{"round":5}', config_note: '调整回合数' }
      ],
      lobby_sort_key: { self_test: ['score'], obt: ['score', 'level'] }
    }
  },
  {
    n: 119,
    name: '武器大师',
    status: 'online',
    days: [70, 66, 65],
    extra: {
      rating_level: 'B',
      exempt_perf_review_state: 'exempt_submitted',
      exempt_perf_review_num: 1,
      performance_service_available: true,
      performance_service_status: 2
    }
  },
  {
    n: 120,
    name: '同步示例',
    status: 'accept',
    days: [11, 6],
    extra: { can_synchronize_pc: true, is_suitable_pc: false, can_update_pc: true }
  },
  {
    n: 121,
    name: '追问示例',
    status: 'online',
    days: [100, 95, 94],
    extra: { pri_type: 1, performance_service_available: true, performance_service_status: 4 }
  },
  {
    n: 122,
    name: '前置模组库',
    status: 'init',
    days: [1],
    extra: { pri_type: 9, price_type: 'free', price: 0, price_rank: -4 }
  },
  { n: 123, name: '皮肤示例', status: 'reject', days: [9, 7], extra: { pri_type: 4 } },
  {
    n: 124,
    name: '礼包示例',
    status: 'online',
    days: [50, 45, 44],
    extra: { pri_type: 5, price_type: 'nosale', price: 0, price_rank: -6 }
  }
]

export const demoId = (n: number): string => `1000000${String(n).padStart(5, '0')}`

function timeOf(now: number, days: number | undefined): string {
  return days === undefined ? '' : stamp(now - days * DAY)
}

export function seedRows(now: number): RawRow[] {
  return SEEDS.map((seed) => ({
    ...BASE_ROW,
    item_id: demoId(seed.n),
    item_name: `演示 ${seed.name}`,
    status: seed.status,
    create_time: timeOf(now, seed.days[0]),
    apply_review_time: timeOf(now, seed.days[1]),
    online_time: timeOf(now, seed.days[2]),
    appoint_online_time: seed.status === 'appoint_online' ? stamp(now + 2 * DAY) : null,
    ...seed.extra
  }))
}

/** 审核意见：覆盖“打包指南”“定价说明”“修改建议”三种跳转。 */
export const FEEDBACK: Readonly<Record<string, RawRow>> = {
  [demoId(112)]: {
    feedback: '<p>资源包打包失败：manifest 中的 uuid 与已上架版本重复。</p>',
    rich_feedback: '',
    pack_error_code: 0
  },
  [demoId(113)]: {
    feedback: '',
    rich_feedback: '<p>定价不符合资源定价规则，请调整定价档位后重新提交。</p>',
    pack_error_code: 41
  },
  [demoId(123)]: {
    feedback: '<p>请补充实机截图，并修正详情介绍中的错别字。</p>',
    rich_feedback: '',
    pack_error_code: 0
  }
}

export const DEFAULT_FEEDBACK: RawRow = {
  feedback: '<p>审核通过，感谢你的投稿。</p>',
  rich_feedback: '',
  pack_error_code: 0
}

/** 首次上架时提示保证金不足的组件。 */
export const DEPOSIT_REQUIRED = [demoId(104)]

/** 复制时提示定价类型不可用的定价类型。 */
export const COPY_BLOCKED_PRICE = 'point'

export const MAINTAIN_ITEMS = [
  { item_id: demoId(121), item_name: '演示 追问示例', update_dt: '2026-05-01', feedback_cnt: 3 },
  { item_id: demoId(124), item_name: '演示 礼包示例', update_dt: '2026-04-12', feedback_cnt: 1 }
]
