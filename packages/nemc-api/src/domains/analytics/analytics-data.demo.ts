/** 数据分析演示数据的生成：同一资源同一天的值固定不变，有起伏与周末效应。 */

export interface DemoResource {
  readonly id: string
  readonly name: string
  /** 平日的新增购买基数。 */
  readonly base: number
  readonly price: 'diamond' | 'point' | 'free'
  readonly unitPrice: number
  /** 人均游玩时长基数（分钟）。 */
  readonly play: number
  readonly upload: string
}

const mod = (
  n: number,
  name: string,
  [base, price, unitPrice, play]: [number, DemoResource['price'], number, number]
): DemoResource => ({
  id: String(10_000_000 + n),
  name,
  base,
  price,
  unitPrice,
  play,
  upload: `2026-0${(n % 9) + 1}-1${n % 10} 10:00:00`
})

export const DEMO_MODS: readonly DemoResource[] = [
  mod(1, '演示模组·星海工坊', [180, 'diamond', 30, 26]),
  mod(2, '演示模组·方块农场', [140, 'point', 600, 31]),
  mod(3, '演示地图·云端遗迹', [95, 'diamond', 20, 42]),
  mod(4, '演示材质·柔光包', [260, 'free', 0, 12]),
  mod(5, '演示模组·机械动力', [120, 'diamond', 45, 38]),
  mod(6, '演示模组·冒险背包', [75, 'diamond', 15, 22]),
  mod(7, '演示地图·迷雾小镇', [60, 'point', 400, 35]),
  mod(8, '演示模组·宠物乐园', [110, 'diamond', 25, 29]),
  mod(9, '演示材质·像素水彩', [150, 'free', 0, 10]),
  mod(10, '演示模组·建筑助手', [85, 'diamond', 18, 47]),
  mod(11, '演示模组·极简菜单', [40, 'free', 0, 8]),
  mod(12, '演示地图·空岛生存', [70, 'diamond', 12, 55])
]

export const DEMO_ADV_PLANS: readonly DemoResource[] = [
  { ...mod(1, '演示广告计划·星海工坊', [60, 'diamond', 30, 0]), id: '40000001' },
  { ...mod(3, '演示广告计划·云端遗迹', [35, 'diamond', 20, 0]), id: '40000002' },
  { ...mod(8, '演示广告计划·宠物乐园', [45, 'diamond', 25, 0]), id: '40000003' }
]

export const DEMO_GOODS: readonly DemoResource[] = [
  { ...mod(21, '演示大厅商品·节日礼包', [55, 'diamond', 60, 0]), id: '20000001' },
  { ...mod(22, '演示大厅商品·炫彩皮肤', [35, 'diamond', 90, 0]), id: '20000002' },
  { ...mod(23, '演示大厅商品·经验加速', [80, 'diamond', 20, 0]), id: '20000003' }
]

export const DEMO_DEVELOPER = { id: '90000001', name: '演示开发者' } as const

/** 演示数据覆盖的天数（截至昨天）。 */
const DEMO_DAYS = 90
const DAY_MS = 86_400_000

/** 由整数种子得到 [0, 1) 的确定值。 */
export function unit(seed: number): number {
  let t = (seed + 0x6d2b79f5) | 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
}

/** 资源 ID 的确定性种子（ID 不一定是数字）。 */
export function seedOf(r: Pick<DemoResource, 'id'>): number {
  let h = 0
  for (const ch of r.id) h = (Math.imul(h, 31) + (ch.codePointAt(0) ?? 0)) % 1_000_003
  return h
}

/**
 * 按 ID 取演示资源；其他演示区域（上架管理等）的组件不在列表中时，按 ID 生成一份，
 * 这样从那里选来的组件也有数据。
 */
export function demoResource(list: readonly DemoResource[], id: string): DemoResource {
  const known = list.find((r) => r.id === id)
  if (known) return known
  const n = seedOf({ id })
  return {
    id,
    name: `演示资源 ${id.slice(-4)}`,
    base: 40 + (n % 120),
    price: n % 3 === 0 ? 'free' : 'diamond',
    unitPrice: 10 + (n % 40),
    play: 10 + (n % 30),
    upload: '2026-03-01 10:00:00'
  }
}

/** 本地日期的序号（自 1970-01-01 起的天数）。 */
function dayOf(date: Date): number {
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS)
}

export const yesterday = (): number => dayOf(new Date()) - 1

/** YYYYMMDD 或 YYYY-MM-DD → 天序号；无法解析时为 NaN。 */
export function parseDay(value: string | null): number {
  const s = (value ?? '').replace(/-/g, '')
  if (!/^\d{8}$/.test(s)) return Number.NaN
  return Math.round(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6)) / DAY_MS)
}

export function dateId(day: number, dash = false): string {
  const iso = new Date(day * DAY_MS).toISOString().slice(0, 10)
  return dash ? iso : iso.replace(/-/g, '')
}

const weekend = (day: number): boolean => {
  const w = new Date(day * DAY_MS).getUTCDay()
  return w === 0 || w === 6
}

const round = (v: number, digits = 0): number => {
  const f = 10 ** digits
  return Math.round(v * f) / f
}

/** 平日 1、周末约 1.35，叠加缓慢起伏与每日扰动。 */
function demand(r: DemoResource, day: number): number {
  const seed = seedOf(r) * 7 + day
  const wave = 1 + 0.25 * Math.sin((day + seedOf(r)) / 9)
  return r.base * wave * (weekend(day) ? 1.35 : 1) * (0.8 + 0.4 * unit(seed))
}

/** 模组某一天的日明细字段（平台字段名）。 */
export function modDay(r: DemoResource, day: number): Record<string, number> {
  const seed = seedOf(r) * 31 + day * 7
  const buys = Math.round(demand(r, day))
  const adds = Math.round(buys * 0.25 * (0.7 + 0.6 * unit(seed + 6)))
  const refunding = r.price !== 'free' && unit(seed + 2) > 0.35
  return {
    cnt_buy: buys,
    download_num: 8_000 + Math.round(r.base * 1.05 * (day - 20_000)) + buys,
    diamond: r.price === 'diamond' ? buys * r.unitPrice : 0,
    points: r.price === 'point' ? buys * r.unitPrice : 0,
    DAU: Math.round(buys * 7.5 * (0.9 + 0.2 * unit(seed + 1))),
    refund_rate: refunding ? round(0.004 + 0.02 * unit(seed + 3), 4) : 0,
    avg_playtime: round(r.play * (0.85 + 0.3 * unit(seed + 4)) * (weekend(day) ? 1.15 : 1), 1),
    focus_cnt: Math.round(buys * 0.12 * (0.6 + 0.8 * unit(seed + 5))),
    wishlist_adds_uv: adds,
    wishlist_removes_uv: Math.round(adds * 0.15),
    wishlist_purchases: Math.round(adds * 0.2),
    wishlist_gifts: Math.round(adds * 0.05)
  }
}

/** 广告计划：展示次数与新增购买。 */
export function advDay(r: DemoResource, day: number): Record<string, number> {
  const buys = Math.round(demand(r, day))
  return { cnt_buy: buys, cnt_show: Math.round(buys * 42 * (0.9 + 0.2 * unit(day + 3))) }
}

/** 联机大厅商品：新增购买与收益。 */
export function goodsDay(r: DemoResource, day: number): Record<string, number> {
  const buys = Math.round(demand(r, day))
  return { cnt_buy: buys, diamond: buys * r.unitPrice }
}

export function fansDay(day: number): number {
  return 3_200 + 6 * (day - 20_000) + Math.round(40 * unit(day))
}

/** 单组件页的评分、超越比例与同类作品均值。 */
export function itemExtras(r: DemoResource, day: number) {
  const seed = seedOf(r) * 13 + day
  const ratio = (k: number) => round(0.35 + 0.6 * unit(seed + k), 4)
  return {
    star_adjusted: round(4 + 0.9 * unit(seedOf(r)), 1),
    pass_buy_cnt_ratio: ratio(1),
    pass_focus_cnt_ratio: ratio(2),
    pass_avg_role_time_ratio: ratio(3),
    role_play_ratio: ratio(4),
    pass_pay_diamond_ratio: ratio(5)
  }
}

const PEER = mod(0, '同类作品', [60, 'diamond', 18, 20])

/** 同类作品均值（iid 为 avg 的行）。 */
export function peerDay(day: number): Record<string, number> {
  const v = modDay(PEER, day)
  return {
    avg_first_type_buy: v['cnt_buy'] ?? 0,
    avg_first_type_role_play: v['DAU'] ?? 0,
    avg_first_type_focus: v['focus_cnt'] ?? 0,
    first_type_avg_role_time: round(18 + 4 * unit(day + 9), 1),
    avg_first_type_diamond: (v['cnt_buy'] ?? 0) * 18
  }
}

/** 范围内（与演示窗口取交集）的每一天。 */
export function daysIn(from: number, to: number, windowDays = DEMO_DAYS): number[] {
  const last = Math.min(to, yesterday())
  const first = Math.max(from, yesterday() - windowDays + 1)
  const days: number[] = []
  for (let d = first; d <= last; d++) days.push(d)
  return days
}

/** 广告计划的起止时间：开始于 60 天前，持续 90 天。 */
export function advPeriod(index: number): { start: string; end: string } {
  const start = yesterday() - 60 + index * 5
  return { start: `${dateId(start, true)} 00:00:00`, end: `${dateId(start + 90, true)} 00:00:00` }
}
