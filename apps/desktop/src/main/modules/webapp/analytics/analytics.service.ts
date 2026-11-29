import type {
  AnalyticsDateRange,
  AnalyticsItemDayRow,
  AnalyticsItemMetric,
  AnalyticsItemRef,
  AnalyticsPerfRow,
  AnalyticsTab,
  NemcClient,
  RankCategory
} from '@workbench/nemc-api'
import { isOk, mapOk, ok, type Result } from '@workbench/shared'
import type {
  AnalyticsContext,
  AnalyticsDayRow,
  AnalyticsItemMetricView,
  AnalyticsItemView,
  AnalyticsPerfSummary,
  AnalyticsSummaryRow,
  Page,
  RankContext,
  RankHotRow,
  RankNewBoard
} from '../../../../shared/dto/analytics'
import { safeImageUrl } from '../../../infra/image-url'
import type { WebappContext } from '../webapp.context'

const DAY_MS = 86_400_000
const round = (v: number, digits: number): number => Number(v.toFixed(digits))
const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length

/** 范围内的每一天（YYYY-MM-DD）。 */
export function daysBetween({ from, to }: AnalyticsDateRange): string[] {
  const start = Date.parse(`${from}T00:00:00Z`)
  const end = Date.parse(`${to}T00:00:00Z`)
  const days: string[] = []
  for (let t = start; t <= end && days.length < 400; t += DAY_MS) {
    days.push(new Date(t).toISOString().slice(0, 10))
  }
  return days
}

/** 数据汇总：逐日明细按资源合计（与网页端一致，日活也是求和）。 */
export function aggregateSummary(rows: readonly AnalyticsDayRow[]): AnalyticsSummaryRow[] {
  const byItem = new Map<string, AnalyticsSummaryRow>()
  for (const { itemId, itemName, uploadTime, values: v } of rows) {
    const p = byItem.get(itemId)
    byItem.set(itemId, {
      itemId,
      itemName,
      uploadTime,
      buys: (p?.buys ?? 0) + v.buys,
      downloads: (p?.downloads ?? 0) + v.downloads,
      diamonds: (p?.diamonds ?? 0) + v.diamonds,
      points: (p?.points ?? 0) + v.points,
      dau: (p?.dau ?? 0) + v.dau
    })
  }
  return [...byItem.values()]
}

/** 性能多模组：时长与帧率平均保留 2 位，内存平均保留 1 位，卡顿次数求和。 */
export function aggregatePerf(rows: readonly AnalyticsPerfRow[]): AnalyticsPerfSummary[] {
  const groups = new Map<string, AnalyticsPerfRow[]>()
  for (const r of rows) {
    let list = groups.get(r.itemId)
    if (!list) {
      list = []
      groups.set(r.itemId, list)
    }
    list.push(r)
  }
  return [...groups.values()].map((g) => ({
    itemId: g[0]?.itemId ?? '',
    itemName: g[0]?.itemName ?? '',
    loadTime: round(mean(g.map((r) => r.loadTime)), 2),
    forecastFps: round(mean(g.map((r) => r.forecastFps)), 2),
    avgTime: round(mean(g.map((r) => r.avgTime)), 2),
    memory: round(mean(g.map((r) => r.memory)), 1),
    count: g.reduce((sum, r) => sum + r.count, 0)
  }))
}

const ITEM_METRICS: readonly AnalyticsItemMetric[] = [
  'buys',
  'dau',
  'follows',
  'playtime',
  'diamonds'
]

/** 新增购买、涨粉、收益求和；日活平均取整；人均时长平均保留 2 位。 */
function itemTotal(metric: AnalyticsItemMetric, values: readonly number[]): number {
  if (metric === 'dau') return Math.round(mean(values))
  if (metric === 'playtime') return round(mean(values), 2)
  return values.reduce((a, b) => a + b, 0)
}

function itemMetric(
  metric: AnalyticsItemMetric,
  dates: readonly string[],
  rows: { own: readonly AnalyticsItemDayRow[]; peer: readonly AnalyticsItemDayRow[] }
): AnalyticsItemMetricView {
  const ownByDate = new Map(rows.own.map((r) => [r.date, r]))
  const peerByDate = new Map(rows.peer.map((r) => [r.date, r]))
  const passes = rows.own.map((r) => r.pass[metric]).filter((v): v is number => v !== null)
  return {
    total: itemTotal(
      metric,
      rows.own.map((r) => r.values[metric])
    ),
    pass: passes.length === 0 ? null : round(mean(passes) * 100, 2),
    own: dates.map((d) => ownByDate.get(d)?.values[metric] ?? null),
    peer: dates.map((d) => peerByDate.get(d)?.peer[metric] ?? null)
  }
}

const plainRow = ({
  date,
  itemId,
  itemName,
  uploadTime,
  advStart,
  advEnd,
  values
}: AnalyticsDayRow) => ({ date, itemId, itemName, uploadTime, advStart, advEnd, values })

/** 单组件数据：逐日对齐本模组与同类作品（iid 为 avg），评分取最后一个非空值。 */
export function itemView(
  rows: readonly AnalyticsItemDayRow[],
  range: AnalyticsDateRange
): AnalyticsItemView {
  const dates = daysBetween(range)
  const own = rows.filter((r) => r.itemId !== 'avg')
  const peer = rows.filter((r) => r.itemId === 'avg')
  const metrics = Object.fromEntries(
    ITEM_METRICS.map((m) => [m, itemMetric(m, dates, { own, peer })])
  ) as Record<AnalyticsItemMetric, AnalyticsItemMetricView>
  const rating =
    own
      .map((r) => r.rating)
      .filter((v): v is number => v !== null)
      .at(-1) ?? null
  return { dates, rows: own.map(plainRow), rating, metrics }
}

type PerfQuery = Parameters<NemcClient['analytics']['performance']>[0]

export interface AnalyticsPageService {
  context(): Promise<Result<AnalyticsContext>>
  probe(tab: AnalyticsTab): Promise<Result<boolean>>
  /** 汇总页：按日期合计。 */
  summary(range: AnalyticsDateRange): Promise<Result<AnalyticsSummaryRow[]>>
  /** 性能页：按组件汇总。 */
  perfSummary(query: PerfQuery): Promise<Result<AnalyticsPerfSummary[]>>
  /** 单组件数据：逐日对齐本模组与同类作品。 */
  item(itemId: string, range: AnalyticsDateRange): Promise<Result<AnalyticsItemView>>
  wishlistDefaults(date: string): Promise<Result<AnalyticsItemRef[]>>
  wishlistSeen(): Promise<Result<null>>
  rankContext(): Promise<Result<RankContext>>
  rankHot(category: RankCategory, start: number): Promise<Result<Page<RankHotRow>>>
  rankNew(category: RankCategory, date: string): Promise<Result<RankNewBoard>>
}

const SIGNED_OUT: AnalyticsContext = {
  signedIn: false,
  demo: false,
  visible: true,
  wishlistBadge: false
}

export function createAnalyticsPageService({ gate }: WebappContext): AnalyticsPageService {
  return {
    async context() {
      const demo = await gate.demo()
      if (demo === null) return ok(SIGNED_OUT)
      const [visibility, spot] = await Promise.all([
        gate.read((c) => c.analytics.visibility()),
        gate.read((c) => c.analytics.wishlistSpot())
      ])
      return ok({
        signedIn: true,
        demo,
        // 开关读取失败时按开放处理，具体数据请求会各自报错
        visible: !isOk(visibility) || visibility.value.dataAnalysis,
        wishlistBadge: isOk(spot) && spot.value
      })
    },
    async probe(tab) {
      if (tab === 'dape') return ok(true)
      const query = { keyword: '', start: 0, span: 5, scene: false }
      const result = await gate.read((c) => c.analytics.pick(tab, query))
      return mapOk(result, (page) => page.total > 0)
    },
    summary: async (range) =>
      mapOk(await gate.read((c) => c.analytics.summary(range)), aggregateSummary),
    perfSummary: async (query) =>
      mapOk(await gate.read((c) => c.analytics.performance(query)), aggregatePerf),
    item: async (itemId, range) =>
      mapOk(await gate.read((c) => c.analytics.itemDays(itemId, range)), (rows) =>
        itemView(rows, range)
      ),
    async wishlistDefaults(date) {
      const top = await gate.read((c) => c.analytics.topItems('pe', { metric: 'buys', date }))
      if (!isOk(top) || top.value.length > 0) return top
      const query = { keyword: '', start: 0, span: 10, scene: true }
      const list = await gate.read((c) => c.analytics.pick('pe', query))
      return mapOk(list, (page) => [...page.items])
    },
    async wishlistSeen() {
      const spot = await gate.read((c) => c.analytics.wishlistSpot())
      if (!isOk(spot) || !spot.value) return mapOk(spot, () => null)
      return gate.write('readSportRemove', (c) => c.analytics.clearWishlistSpot())
    },
    async rankContext() {
      const types = await gate.read((c) => c.siteConfig.peItemTypes())
      return ok({ typeNames: isOk(types) ? types.value : {} })
    },
    async rankHot(category, start) {
      const result = await gate.read((c) => c.analytics.rankHot(category, { start, span: 10 }))
      if (!isOk(result)) return result
      const items = result.value.items.map((r) => ({ ...r, iconUrl: safeImageUrl(r.iconUrl) }))
      return ok({ items, total: result.value.total })
    },
    async rankNew(category, date) {
      const result = await gate.read((c) => c.analytics.rankNew(category, date))
      if (!isOk(result)) return result
      const items = result.value.items.map((r) => ({ ...r, iconUrl: safeImageUrl(r.iconUrl) }))
      return ok({ period: result.value.period, items })
    }
  }
}
