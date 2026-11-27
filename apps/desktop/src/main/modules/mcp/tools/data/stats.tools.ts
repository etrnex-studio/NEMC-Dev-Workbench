/** 数据与收益的只读工具：首页概览、逐日数据、按作品汇总、月度明细与单组件数据；口径与工作台的“数据分析”页一致。 */
import { z } from 'zod'
import { fail, isOk, mapOk, ok, type Result } from '@workbench/shared'
import {
  RANGE_RULES,
  TRACK_METRICS,
  dailyMinDate,
  hasDaily
} from '../../../../../shared/analytics-rules'
import type {
  AnalyticsDateRange,
  AnalyticsItemMetric,
  AnalyticsItemView,
  AnalyticsMetric,
  AnalyticsMonthRow,
  AnalyticsTab
} from '../../../../../shared/dto/analytics'
import type { SquareMetric } from '../../../../../shared/dto/community'
import { defineTool } from '../define'
import { itemId } from '../platform/platform.tools'
import {
  dateArg,
  localDay,
  localMonthsAgo,
  monthArg,
  resolveMonths,
  resolveRange
} from './stats-range'

/** 数据都截至昨天；日期按本机时区。 */
const DATE_NOTE =
  '数据截至昨天（当天的数据次日才有），日期为本机日期 YYYY-MM-DD；输出的 range 是实际查询的范围。'

const METRIC_NOTE =
  '指标：buys 新增购买、downloads 销售总量、diamonds 钻石收益、points 绿宝石收益、dau 日活、refundRate 退款率（小数）、playtime 人均游玩时长（分钟）、follows 组件涨粉、shows 广告展示数、fans 开发者粉丝数。'

const tab = z
  .enum(['pe', 'lobby', 'adv', 'dape'])
  .default('pe')
  .describe('pe 模组（默认）、lobby 联机大厅商品、adv 广告计划、dape 开发者账号（只有 fans）')
const metric = z.enum([
  'buys',
  'downloads',
  'diamonds',
  'points',
  'dau',
  'refundRate',
  'playtime',
  'follows',
  'shows',
  'fans'
])
const from = dateArg.describe('开始日期 YYYY-MM-DD；不填时按默认天数往前推')
const to = dateArg.describe('结束日期 YYYY-MM-DD；不填或晚于昨天时为昨天')
const MAX_ROWS = 500

const trend = (m: SquareMetric, reference: 'lastMonth' | 'avg14Days') => ({
  value: m.value,
  [reference]: m.reference,
  trend: m.trend
})

export const statsOverview = defineTool({
  name: 'stats_overview',
  group: 'data',
  risk: 'read',
  title: '数据概览',
  description:
    '当前账号在开发者平台（手机版）的概览，与工作台首页一致：本月与昨日的钻石收益、本月与昨日的销售总量（截至昨天，附上月或近 14 天日均的对照与趋势），本月激励金，组件数（已上架、审核中、未通过、草稿）。按作品、按天或按月细看用其他 stats_* 工具，结算金额用 income_settlements。',
  input: {},
  async run(_args, { call }) {
    const [square, incentive, counts] = await Promise.all([
      call('community:square', null),
      call('incentive:overview', null),
      call('listing:counts', { types: [], statuses: ['online', 'reviewing', 'rejected', 'draft'] })
    ])
    if (!isOk(square)) return square
    const a = square.value.analysis
    return ok({
      today: localDay(0),
      dataUntil: localDay(-1),
      diamonds: a && {
        thisMonth: trend(a.monthDiamond, 'lastMonth'),
        yesterday: trend(a.dayDiamond, 'avg14Days')
      },
      downloads: a && {
        thisMonth: trend(a.monthDownload, 'lastMonth'),
        yesterday: trend(a.dayDownload, 'avg14Days')
      },
      ...(a ? {} : { note: '平台关闭了首页的数据汇总（网页端显示为 00），可以改用 stats_daily' }),
      incentiveFundThisMonth: isOk(incentive) ? (incentive.value?.monthFund ?? null) : null,
      items: isOk(counts) ? { total: counts.value.total, ...counts.value.statuses } : null
    })
  }
})

/** 要的指标：空为该类别的全部；全部作品的合计只有部分指标。 */
function metricsOf(
  t: AnalyticsTab,
  requested: readonly AnalyticsMetric[],
  totals: boolean
): Result<readonly AnalyticsMetric[]> {
  const allowed = TRACK_METRICS[t].filter((m) => !totals || hasDaily(m))
  const invalid = requested.filter((m) => !allowed.includes(m))
  if (invalid.length > 0) {
    const scope = totals ? '全部作品的每日合计' : '逐个组件'
    return fail('invalid', `${t} 的${scope}没有 ${invalid.join('、')}；可用：${allowed.join('、')}`)
  }
  return ok(requested.length > 0 ? requested : allowed)
}

/** 紧凑的表格：列名一次，行为数组；超出上限时截断并说明。 */
function table(range: AnalyticsDateRange, columns: readonly string[], rows: unknown[][]) {
  return {
    range,
    columns,
    rows: rows.slice(0, MAX_ROWS),
    ...(rows.length > MAX_ROWS
      ? { truncated: `共 ${rows.length} 行，只给出前 ${MAX_ROWS} 行；请缩小日期范围或减少组件` }
      : {})
  }
}

export const statsDaily = defineTool({
  name: 'stats_daily',
  group: 'data',
  risk: 'read',
  title: '逐日数据',
  description: `数据分析的“数据跟踪”：按天列出指标。不给 itemIds 时为全部作品的每日合计（没有退款率、人均游玩时长、组件涨粉），给 itemIds 时逐个组件列出。日期范围最多 ${RANGE_RULES.track.maxDays} 天，默认最近 7 天。${METRIC_NOTE}${DATE_NOTE}`,
  input: {
    tab,
    from,
    to,
    itemIds: z.array(itemId).max(10).default([]).describe('逐个列出这些组件；空为全部作品的合计'),
    metrics: z.array(metric).max(10).default([]).describe('只要这些指标；空为该类别的全部')
  },
  async run(args, { call }) {
    const totals = args.itemIds.length === 0 && args.tab !== 'dape'
    const metrics = metricsOf(args.tab, args.metrics, totals)
    if (!isOk(metrics)) return metrics
    const minDate = metrics.value.map(dailyMinDate).sort().at(-1)
    const range = resolveRange(args, { ...RANGE_RULES.track, minDate }, { defaultDays: 7 })
    if (!isOk(range)) return range
    const values = (v: Readonly<Record<AnalyticsMetric, number>>) => metrics.value.map((m) => v[m])
    if (totals) {
      const sums = await call('analytics:day-sums', { tab: args.tab, range: range.value })
      return mapOk(sums, (rows) =>
        table(
          range.value,
          ['date', ...metrics.value],
          rows.map((r) => [r.date, ...values(r.values)])
        )
      )
    }
    const days = await call('analytics:days', {
      tab: args.tab,
      range: range.value,
      itemIds: args.itemIds
    })
    return mapOk(days, (rows) =>
      table(
        range.value,
        ['date', 'itemId', 'itemName', ...metrics.value],
        rows.map((r) => [r.date, r.itemId, r.itemName, ...values(r.values)])
      )
    )
  }
})

export const statsByItem = defineTool({
  name: 'stats_by_item',
  group: 'data',
  risk: 'read',
  title: '按作品汇总',
  description: `数据分析的“数据汇总”：日期范围内每个作品的新增购买、销售总量、钻石收益、绿宝石收益与日活（各天之和，与网页端一致），按钻石收益从高到低，附全部作品的合计。日期范围最多 ${RANGE_RULES.summary.maxDays} 天，默认最近 7 天。${DATE_NOTE}`,
  input: { from, to },
  async run(args, { call }) {
    const range = resolveRange(args, RANGE_RULES.summary, { defaultDays: 7 })
    if (!isOk(range)) return range
    return mapOk(await call('analytics:summary', { range: range.value }), (rows) => {
      const sum = (key: 'buys' | 'downloads' | 'diamonds' | 'points') =>
        rows.reduce((total, r) => total + r[key], 0)
      const items = [...rows]
        .sort((a, b) => b.diamonds - a.diamonds)
        .map(({ dau, ...r }) => ({ ...r, dauSum: dau }))
      return {
        range: range.value,
        totals: {
          buys: sum('buys'),
          downloads: sum('downloads'),
          diamonds: sum('diamonds'),
          points: sum('points')
        },
        items
      }
    })
  }
})

/** 月度明细各类别的字段，与网页端的表格列一致；广告的收益为 0 表示平台尚未计算。 */
const MONTH_FIELDS = {
  pe: (r: AnalyticsMonthRow) => ({
    totalDiamonds: r.totalDiamonds,
    sharableFlow: r.sharableFlow,
    developerShare: r.developerShare,
    downloads: r.downloads,
    avgDau: r.avgDau,
    avgDayBuys: r.avgDayBuys,
    mau: r.mau
  }),
  adv: (r: AnalyticsMonthRow) => ({
    advStart: r.advStart.slice(0, 10),
    advEnd: r.advEnd.slice(0, 10),
    buys: r.buys,
    shows: r.shows,
    advCpm: r.advCpm === 0 ? null : r.advCpm,
    advIncome: r.advCpm === 0 ? null : r.advIncome
  }),
  lobby: (r: AnalyticsMonthRow) => ({ avgDayBuys: r.avgDayBuys })
} as const

/** 按月分组，每月附合计（只对可相加的字段）。 */
function byMonth(t: keyof typeof MONTH_FIELDS, rows: readonly AnalyticsMonthRow[]) {
  const months = new Map<string, AnalyticsMonthRow[]>()
  for (const r of rows)
    months.set(r.month.slice(0, 7), [...(months.get(r.month.slice(0, 7)) ?? []), r])
  const sum = (
    group: readonly AnalyticsMonthRow[],
    key: 'totalDiamonds' | 'sharableFlow' | 'developerShare' | 'downloads'
  ) => group.reduce((total, r) => total + r[key], 0)
  return [...months].map(([month, group]) => ({
    month,
    ...(t === 'pe'
      ? {
          totals: {
            totalDiamonds: sum(group, 'totalDiamonds'),
            sharableFlow: sum(group, 'sharableFlow'),
            developerShare: sum(group, 'developerShare'),
            downloads: sum(group, 'downloads')
          }
        }
      : {}),
    items: group.map((r) => ({ itemId: r.itemId, itemName: r.itemName, ...MONTH_FIELDS[t](r) }))
  }))
}

export const statsMonthly = defineTool({
  name: 'stats_monthly',
  group: 'data',
  risk: 'read',
  title: '月度明细',
  description: `数据分析的“月度明细”：按月列出每个作品的数据，模组附每月合计。pe：钻石流水 totalDiamonds、可分成流水 sharableFlow、开发者分成 developerShare、销售总量、日均活跃、日均新增购买、月活跃人数；adv：广告起止、新增购买、展示数、单次曝光收益 advCpm 与当月广告收益 advIncome（null 表示平台尚未计算）；lobby：日均新增购买。可分成流水与开发者分成的单位平台没有注明，转述时照原值并说明；实际结算金额（元）用 income_settlements。月份为 YYYY-MM，最多相隔 ${RANGE_RULES.months.maxMonths} 个月，默认本月。`,
  input: {
    tab: z
      .enum(['pe', 'adv', 'lobby'])
      .default('pe')
      .describe('pe 模组（默认）、adv 广告计划、lobby 联机大厅商品'),
    from: monthArg.describe('开始月份 YYYY-MM；不填与结束月份相同'),
    to: monthArg.describe('结束月份 YYYY-MM；不填为本月')
  },
  async run(args, { call }) {
    const range = resolveMonths(args, RANGE_RULES.months)
    if (!isOk(range)) return range
    const rows = await call('analytics:months', {
      tab: args.tab,
      range: range.value,
      date: localMonthsAgo(1)
    })
    return mapOk(rows, (r) => ({ range: range.value, months: byMonth(args.tab, r) }))
  }
})

const ITEM_METRICS: readonly AnalyticsItemMetric[] = [
  'buys',
  'dau',
  'follows',
  'playtime',
  'diamonds'
]

const itemStatsOf = (range: AnalyticsDateRange, v: AnalyticsItemView) => ({
  range,
  rating: v.rating,
  summary: Object.fromEntries(
    ITEM_METRICS.map((m) => [
      m,
      { total: v.metrics[m].total, beatsPeersPercent: v.metrics[m].pass }
    ])
  ),
  daily: {
    columns: ['date', ...ITEM_METRICS.flatMap((m) => [m, `${m}PeerAvg`])],
    rows: v.dates.map((d, i) => [
      d,
      ...ITEM_METRICS.flatMap((m) => [v.metrics[m].own[i], v.metrics[m].peer[i]])
    ])
  }
})

export const statsItem = defineTool({
  name: 'stats_item',
  group: 'data',
  risk: 'read',
  title: '单组件数据',
  description: `一个组件与同类作品的对比（数据分析的单组件页）：评分；新增购买、组件涨粉、钻石收益为合计，日活与人均游玩时长（分钟）为日均；beatsPeersPercent 为超越同类作品的百分比；daily 逐日列出本组件与同类作品均值。只能查最近 ${RANGE_RULES.item.pastDays} 天内，默认最近 7 天。${DATE_NOTE}`,
  input: { itemId, from, to },
  async run(args, { call }) {
    const range = resolveRange(args, RANGE_RULES.item, { defaultDays: 7 })
    if (!isOk(range)) return range
    const view = await call('analytics:item', { itemId: args.itemId, range: range.value })
    return mapOk(view, (v) => itemStatsOf(range.value, v))
  }
})
