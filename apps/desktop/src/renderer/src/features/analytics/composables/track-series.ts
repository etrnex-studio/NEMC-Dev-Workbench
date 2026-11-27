import type {
  AnalyticsDayRow,
  AnalyticsDaySum,
  AnalyticsMetric
} from '../../../../../shared/dto/analytics'
import type { ChartSeries } from '../../../components/base/TrendChart.vue'
import { DAILY_TONE, toneAt, type SelectedItem } from './metrics'

export interface PieSlice {
  readonly name: string
  readonly value: number
  readonly tone: string
}

/** 按日期对齐：缺数据的日子留空（网页端按响应顺序排列，不补位）。 */
export function lineSeries(
  rows: readonly AnalyticsDayRow[],
  items: readonly SelectedItem[],
  view: { metric: AnalyticsMetric; dates: readonly string[] }
): ChartSeries[] {
  const byKey = new Map(rows.map((r) => [`${r.itemId}|${r.date}`, r.values[view.metric]]))
  return items.map((item, i) => ({
    name: item.name || item.id,
    tone: toneAt(i),
    values: view.dates.map((d) => byKey.get(`${item.id}|${d}`) ?? null)
  }))
}

export function dailySeries(
  sums: readonly AnalyticsDaySum[],
  name: string,
  view: { metric: AnalyticsMetric; dates: readonly string[] }
): ChartSeries {
  // 网页端按返回顺序逐条取值；返回里没有日期时同样按顺序对齐
  const dated = sums.every((s) => s.date)
  const byDate = new Map(sums.map((s) => [s.date, s.values[view.metric]]))
  const at = (d: string, i: number) => (dated ? byDate.get(d) : sums[i]?.values[view.metric])
  return { name, tone: DAILY_TONE, values: view.dates.map((d, i) => at(d, i) ?? null) }
}

/** 扇形图：每个资源取所选范围的合计，保留 2 位。 */
export function pieSlices(
  rows: readonly AnalyticsDayRow[],
  items: readonly SelectedItem[],
  metric: AnalyticsMetric
): PieSlice[] {
  return items.map((item, i) => {
    const total = rows
      .filter((r) => r.itemId === item.id)
      .reduce((sum, r) => sum + r.values[metric], 0)
    return { name: item.name || item.id, value: Number(total.toFixed(2)), tone: toneAt(i) }
  })
}

/** 用明细中的名称补全只记住了 ID 的已选资源。 */
export function withNames(
  items: readonly SelectedItem[],
  rows: readonly AnalyticsDayRow[]
): SelectedItem[] {
  const names = new Map(rows.map((r) => [r.itemId, r.itemName]))
  return items.map((item) => (item.name ? item : { ...item, name: names.get(item.id) ?? '' }))
}
