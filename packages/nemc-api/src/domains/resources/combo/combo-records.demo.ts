/** 整合包演示数据：覆盖列表每种状态与按钮条件、合作整合包的各个步骤；全部虚构。 */
type Raw = Record<string, unknown>

const DAY = 86_400_000
const BASE = Date.UTC(2026, 10, 1, 2)

/** 演示图片：纯色 SVG，避免引用任何真实素材。 */
export const demoImage = (color: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><rect width="16" height="9" fill="${color}"/></svg>`
  )}`

/** 本人的手机版资源：添加资源弹窗与整合包资源表共用。 */
export const PE_ITEMS: readonly Raw[] = [
  ['demo-pe-1', '演示核心玩法', 2, 300, 'diamond', 'online'],
  ['demo-pe-2', '演示附属地图', 1, 200, 'diamond', 'accept'],
  ['demo-pe-3', '演示材质光影', 3, 120, 'diamond', 'online'],
  ['demo-pe-4', '演示皮肤合集', 4, 60, 'point', 'online'],
  ['demo-pe-5', '演示纯联机大厅', 6, 0, 'free', 'online'],
  ['demo-pe-6', '演示同步地图', 6, 180, 'diamond', 'online', { is_sync: true }],
  ['demo-pe-7', '演示生存地图', 1, 150, 'diamond', 'online'],
  ['demo-pe-8', '演示待定价附加包', 2, 90, 'diamond', 'reviewing', { price_rank: -100 }],
  ['demo-pe-9', '演示先行组件', 2, 80, 'diamond', 'online', { is_ea: true }],
  ['demo-pe-10', '演示礼包', 5, 30, 'diamond', 'self_test'],
  ['demo-pe-11', '演示个性化饰品', 7, 50, 'diamond', 'appoint_online'],
  ['demo-pe-12', '演示建筑附加包', 2, 110, 'diamond', 'preparing']
].map(([id, name, type, price, priceType, status, extra], i) => ({
  item_id: id,
  item_name: name,
  pri_type: type,
  price,
  price_type: priceType,
  status,
  create_time: BASE - (i + 3) * DAY,
  apply_review_time: BASE - (i + 2) * DAY,
  is_sync: false,
  price_rank: 1,
  is_ea: false,
  ...(extra as Raw | undefined)
}))

const itemById = (id: string): Raw => PE_ITEMS.find((i) => i['item_id'] === id) ?? {}

/** 整合包中的资源行；nickname 为虚构昵称，开发者 ID 用虚构占位。 */
export function relateItem(id: string, options: { core?: boolean; partner?: boolean } = {}): Raw {
  return {
    ...itemById(id),
    nickname: options.partner ? '演示合作者' : '演示开发者',
    urs: options.partner ? 'demo-partner' : 'demo-self',
    is_confirm: !options.partner,
    is_core: options.core ?? false
  }
}

const discount = (percent: number, begin = 0, end = 0): Raw => ({
  discount: percent,
  vip_discount: percent,
  begin_at: begin,
  end_at: end
})

const SECOND_BEGIN = Math.floor(Date.UTC(2026, 11, 1, -8) / 1000)

interface ComboSeed {
  readonly id: string
  readonly name: string
  readonly status: string
  readonly row?: Raw
  readonly detail?: Raw
}

const SEEDS: readonly ComboSeed[] = [
  { id: 'demo-combo-1', name: '演示整合包（待提交）', status: 'init' },
  {
    id: 'demo-combo-2',
    name: '演示整合包（审核中）',
    status: 'reviewing',
    row: { urgent_status: 0 }
  },
  {
    id: 'demo-combo-3',
    name: '演示整合包（已加急）',
    status: 'reviewing',
    row: { urgent_status: 1 }
  },
  { id: 'demo-combo-4', name: '演示整合包（已上架）', status: 'online' },
  { id: 'demo-combo-5', name: '演示整合包（已过审）', status: 'accept' },
  {
    id: 'demo-combo-6',
    name: '演示整合包（已弱下架）',
    status: 'accept',
    row: { weak_offline: true }
  },
  {
    id: 'demo-combo-7',
    name: '演示整合包（定时上架）',
    status: 'appoint_online',
    row: { appoint_online_time: '2026-12-01 10:00:00' }
  },
  { id: 'demo-combo-8', name: '演示整合包（未通过）', status: 'reject' },
  { id: 'demo-combo-9', name: '演示整合包（自测中）', status: 'self_test' },
  { id: 'demo-combo-10', name: '演示整合包（处理中）', status: 'preparing' },
  {
    id: 'demo-combo-11',
    name: '演示合作整合包（添加阶段）',
    status: 'init',
    detail: { is_union: true, union_status: 1 }
  },
  {
    id: 'demo-combo-12',
    name: '演示合作整合包（最终确认）',
    status: 'init',
    detail: { is_union: true, union_status: 3 }
  },
  {
    id: 'demo-combo-13',
    name: '演示合作整合包（受邀添加）',
    status: 'init',
    row: { is_creator: false },
    detail: { is_union: true, union_status: 1 }
  },
  {
    id: 'demo-combo-14',
    name: '演示合作整合包（受邀确认）',
    status: 'reject',
    row: { is_creator: false },
    detail: { is_union: true, union_status: 2 }
  }
]

const ONLINE = new Set(['online', 'accept', 'appoint_online'])

function row(seed: ComboSeed, index: number): Raw {
  return {
    item_id: seed.id,
    item_name: seed.name,
    create_time: BASE - index * DAY,
    apply_review_time: seed.status === 'init' ? null : BASE - index * DAY + 3_600_000,
    status: seed.status,
    is_creator: true,
    urgent_status: 0,
    weak_offline: false,
    // 上架时间在三天内，用来演示“重复提审”确认
    online_time: ONLINE.has(seed.status) ? Date.now() - DAY : null,
    ...seed.row
  }
}

function items(seed: ComboSeed): Raw[] {
  const partner = seed.detail?.['is_union'] === true
  return [
    relateItem('demo-pe-1', { core: true }),
    relateItem('demo-pe-2', { partner }),
    relateItem('demo-pe-3')
  ]
}

function detail(seed: ComboSeed, r: Raw): Raw {
  const union = seed.detail?.['is_union'] === true
  return {
    item_name: seed.name,
    status: seed.status,
    online_time: r['online_time'],
    pack_type: 0,
    is_creator: r['is_creator'],
    default_discount: [discount(90)],
    time_limit_discount: [discount(70, SECOND_BEGIN, SECOND_BEGIN + 7 * 86_400 - 1)],
    relate_item_list: items(seed),
    info: '<p>演示整合包详情：包含一个核心玩法、一张附属地图与一套材质光影。</p>',
    update_summary: seed.status === 'online' ? '修复了演示地图中的出生点位置。' : '',
    channel: [{ channel_id: 1, channel_url: demoImage('#52a535') }],
    video_info_list: [],
    weak_offline: r['weak_offline'],
    weak_offline_reason: '',
    ...(union
      ? {
          union_dev_infos: [
            { head_img: '', nickname: '演示开发者' },
            { head_img: '', nickname: '演示合作者' }
          ],
          share_token: 'demo-invite',
          share_token_expire: Math.floor(Date.now() / 1000) + 7 * 86_400
        }
      : {}),
    ...seed.detail
  }
}

export interface ComboRecord {
  row: Raw
  detail: Raw
}

export function seedCombos(): ComboRecord[] {
  return SEEDS.map((seed, i) => {
    const r = row(seed, i)
    return { row: r, detail: detail(seed, r) }
  })
}
