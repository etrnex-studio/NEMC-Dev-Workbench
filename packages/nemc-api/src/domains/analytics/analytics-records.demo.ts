import {
  advDay,
  advPeriod,
  dateId,
  daysIn,
  goodsDay,
  modDay,
  seedOf,
  unit,
  yesterday,
  type DemoResource
} from './analytics-data.demo'

type Row = Record<string, unknown>
export type DemoKind = 'mod' | 'adv' | 'goods'

const DAY_FIELDS: Readonly<
  Record<DemoKind, (r: DemoResource, day: number) => Record<string, number>>
> = { mod: modDay, adv: advDay, goods: goodsDay }

const sumOf = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0)

/** 日明细行：按日期升序，同一天按资源顺序。 */
export function dayRows(kind: DemoKind, resources: readonly DemoResource[], days: number[]): Row[] {
  return days.flatMap((day) =>
    resources.map((r, i) => ({
      dateid: dateId(day),
      iid: r.id,
      res_name: r.name,
      upload_time: r.upload,
      ...(kind === 'adv' ? advTimes(i) : {}),
      ...DAY_FIELDS[kind](r, day)
    }))
  )
}

function advTimes(index: number): Row {
  const p = advPeriod(index)
  return { adv_start_time: p.start, adv_end_time: p.end }
}

/** 每日汇总：全部资源逐日合计，比例类字段取平均。 */
export function daySumRows(kind: DemoKind, resources: readonly DemoResource[], days: number[]) {
  return days.map((day) => {
    const values = resources.map((r) => DAY_FIELDS[kind](r, day))
    const fields = Object.keys(values[0] ?? {})
    const total = (f: string) => sumOf(values.map((v) => v[f] ?? 0))
    const mean = (f: string) => Math.round((total(f) / Math.max(1, values.length)) * 1e4) / 1e4
    const averaged = new Set(['refund_rate', 'avg_playtime'])
    return {
      dateid: dateId(day),
      ...Object.fromEntries(
        fields.map((f) => [`total_${f.toLowerCase()}`, averaged.has(f) ? mean(f) : total(f)])
      )
    }
  })
}

/** Top10：按参照日起 30 天的指标合计排序。 */
export function topRows(
  kind: DemoKind,
  resources: readonly DemoResource[],
  { from, sort }: { from: number; sort: string }
) {
  const days = daysIn(from, from + 29, 400)
  const score = (r: DemoResource) => sumOf(days.map((d) => DAY_FIELDS[kind](r, d)[sort] ?? 0))
  return [...resources]
    .map((r) => ({ r, s: score(r) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 10)
    .map(({ r }) => ({ iid: r.id, res_name: r.name }))
}

/** 月度明细：近一年内每月按资源汇总，月份降序；当月广告收益尚未计算。 */
export function monthRows(
  kind: DemoKind,
  resources: readonly DemoResource[],
  range: [number, number]
) {
  const months = monthStarts(range[0], Math.min(range[1], yesterday()))
  return months.reverse().flatMap((start) => {
    const end = new Date(start * 86_400_000)
    end.setUTCMonth(end.getUTCMonth() + 1)
    const days = daysIn(start, Math.round(end.getTime() / 86_400_000) - 1, 400)
    if (days.length === 0) return []
    const current = days.at(-1) === yesterday()
    return resources.map((r, i) => monthRow({ kind, r, index: i, days, start, current }))
  })
}

function monthStarts(from: number, to: number): number[] {
  const starts: number[] = []
  const d = new Date(from * 86_400_000)
  d.setUTCDate(1)
  while (d.getTime() / 86_400_000 <= to) {
    starts.push(Math.round(d.getTime() / 86_400_000))
    d.setUTCMonth(d.getUTCMonth() + 1)
  }
  return starts
}

interface MonthInput {
  kind: DemoKind
  r: DemoResource
  index: number
  days: number[]
  start: number
  current: boolean
}

function monthRow({ kind, r, index, days, start, current }: MonthInput): Row {
  const values = days.map((d) => DAY_FIELDS[kind](r, d))
  const total = (f: string) => sumOf(values.map((v) => v[f] ?? 0))
  const diamonds = total('diamond')
  const cpm = current ? 0 : Math.round((0.008 + 0.01 * unit(start + index)) * 1e4) / 1e4
  return {
    monthid: dateId(start),
    iid: r.id,
    res_name: r.name,
    upload_time: r.upload,
    total_diamond: diamonds,
    sharable_flow: Math.round(diamonds * 0.7),
    developer_share: Math.round(diamonds * 0.49),
    download_num: total('cnt_buy'),
    avg_dau: Math.round(total('DAU') / days.length),
    avg_day_buy: Math.round(total('cnt_buy') / days.length),
    mau: Math.round((total('DAU') / days.length) * 4.2),
    ...(kind === 'adv' ? advTimes(index) : {}),
    cnt_buy: total('cnt_buy'),
    cnt_show: total('cnt_show'),
    adv_one_cpm: cpm,
    adv_item_income: Math.round(total('cnt_show') * cpm * 100) / 100
  }
}

const REASONS = ['与描述不符', '误购', '无法正常使用', '重复购买', '其他']

/** 退款明细：约一半的日子有退款，按 1–3 个原因拆分。 */
export function refundRows(resources: readonly DemoResource[], days: number[]): Row[] {
  return days.flatMap((day) =>
    resources
      .filter((r) => r.price !== 'free')
      .flatMap((r) => {
        const seed = seedOf(r) * 17 + day
        if (unit(seed) < 0.5) return []
        const total = 1 + Math.floor(unit(seed + 1) * 6)
        const kinds = Math.min(total, 1 + Math.floor(unit(seed + 2) * 3))
        return Array.from({ length: kinds }, (_, k) => {
          const count = k === kinds - 1 ? total - (kinds - 1) : 1
          return {
            dateid: dateId(day),
            iid: r.id,
            res_name: r.name,
            upload_time_first: r.upload,
            cnt_iid_refund: total,
            refund_reason: REASONS[(Math.floor(unit(seed + 3) * 5) + k) % REASONS.length],
            cnt_refund_reason: count,
            refund_reason_rate: Math.round((count / total) * 1e4) / 1e4
          }
        })
      })
  )
}

const FUNCS = [
  ['scripts.demo.server.tick', 'OnServerTick'],
  ['scripts.demo.client.ui.panel_with_a_long_module_name', 'RefreshInventoryPanelAndTooltips'],
  ['scripts.demo.server.spawn', 'SpawnWave'],
  ['scripts.demo.common.path', 'FindPath']
] as const

/** 性能数据：每个模组每天 2–3 个卡顿函数，另带预测值。 */
export function perfRows(resources: readonly DemoResource[], days: number[]): Row[] {
  return days.flatMap((day) =>
    resources.flatMap((r) => {
      const seed = seedOf(r) * 23 + day
      const n = 2 + Math.floor(unit(seed) * 2)
      return Array.from({ length: n }, (_, k) => {
        const [module, funcname] = FUNCS[(k + seedOf(r)) % FUNCS.length] ?? FUNCS[0]
        const u = (o: number) => unit(seed + o * 11 + k)
        return {
          item_id: r.id,
          item_name: r.name,
          date: dateId(day, true),
          fps: Math.round((22 + 25 * u(1)) * 10) / 10,
          avg_time: Math.round((0.3 + 0.9 * u(2)) * 100) / 100,
          cnt: 1 + Math.floor(u(3) * 30),
          module,
          funcname,
          forecast_loading_time: Math.round((2 + 6 * unit(seedOf(r))) * 100) / 100,
          forecast_fps: Math.round((40 + 20 * u(4)) * 10) / 10,
          mem_pred: Math.round((300 + 600 * unit(seedOf(r) + 5)) * 10) / 10,
          is_self_item: true
        }
      })
    })
  )
}
