import { h } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { NButton, type DataTableColumn } from 'naive-ui'
import type {
  AnalyticsDayRow,
  AnalyticsMetric,
  AnalyticsTab
} from '../../../../../shared/dto/analytics'
import { percentText } from './metrics'
import { column } from './table'

type Columns = DataTableColumn<AnalyticsDayRow>[]

interface Kit {
  c: (key: string) => string
  metric: (key: string, m: AnalyticsMetric) => DataTableColumn<AnalyticsDayRow>
  refundRate: () => DataTableColumn<AnalyticsDayRow>
  head: (link: boolean) => Columns
}

function useKit(): Kit {
  const { t } = useI18n()
  const router = useRouter()
  const c = (key: string): string => t(`analytics.columns.${key}`)
  // 资源名称可以打开单组件数据页（网页端没有找到入口）
  const itemLink = (r: AnalyticsDayRow) =>
    h(
      NButton,
      {
        text: true,
        type: 'primary',
        onClick: () =>
          router.push({
            name: 'analyticsItem',
            params: { id: r.itemId },
            query: { name: r.itemName }
          })
      },
      () => r.itemName
    )
  return {
    c,
    metric: (key, m) => column<AnalyticsDayRow>(c(key), (r) => r.values[m]),
    refundRate: () =>
      column<AnalyticsDayRow>(c('refundRate'), (r) => r.values.refundRate, {
        render: (r) => percentText(r.values.refundRate)
      }),
    head: (link) => [
      column(c('date'), (r) => r.date),
      column(c('itemId'), (r) => r.itemId),
      column(c('itemName'), (r) => r.itemName, { render: link ? itemLink : undefined, width: 140 }),
      column(c('uploadTime'), (r) => r.uploadTime, { width: 150 })
    ]
  }
}

function trackColumns({ c, metric, refundRate, head }: Kit): Record<AnalyticsTab, () => Columns> {
  return {
    pe: () => [
      ...head(true),
      metric('buys', 'buys'),
      metric('downloads', 'downloads'),
      metric('diamonds', 'diamonds'),
      metric('points', 'points'),
      metric('dau', 'dau'),
      metric('playtime', 'playtime'),
      refundRate(),
      metric('follows', 'follows')
    ],
    adv: () => [
      ...head(false),
      metric('buys', 'buys'),
      column(c('advStart'), (r) => r.advStart, { width: 150 }),
      column(c('advEnd'), (r) => r.advEnd, { width: 150 }),
      metric('shows', 'shows')
    ],
    lobby: () => [
      column(c('date'), (r) => r.date),
      column(c('goodsId'), (r) => r.itemId),
      column(c('goodsName'), (r) => r.itemName, { width: 140 }),
      metric('buys', 'buys'),
      metric('diamonds', 'diamonds')
    ],
    dape: () => [
      column(c('date'), (r) => r.date),
      column(c('developerId'), (r) => r.itemId),
      column(c('nickname'), (r) => r.itemName),
      metric('fans', 'fans')
    ]
  }
}

/** 日明细表格的列：数据跟踪各类别、愿望单与单组件数据（docs/internal/platform/features/data-income.md §4）。 */
export function useDayColumns() {
  const kit = useKit()
  const { metric, refundRate, head } = kit

  const wishlist = (): Columns => [
    ...head(true).slice(0, 3),
    metric('wishlistAdds', 'wishlistAdds'),
    metric('wishlistRemoves', 'wishlistRemoves'),
    metric('wishlistPurchases', 'wishlistPurchases'),
    metric('wishlistGifts', 'wishlistGifts')
  ]

  /** 单组件数据：收益列只对钻石定价显示。 */
  const item = (diamond: boolean): Columns => [
    ...head(false),
    metric('buys', 'buys'),
    ...(diamond ? [metric('diamonds', 'diamonds')] : []),
    metric('dau', 'dau'),
    metric('itemFollows', 'follows'),
    metric('playtime', 'playtime'),
    refundRate()
  ]

  return { track: trackColumns(kit), wishlist, item }
}
