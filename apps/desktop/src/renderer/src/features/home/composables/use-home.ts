import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AnalyticsDateRange, AnalyticsDaySum } from '../../../../../shared/dto/analytics'
import type { CommunityBadges, SquareMetric, SquareView } from '../../../../../shared/dto/community'
import type {
  ItemBrief,
  ListingCounts,
  ListingRowView,
  ListingStatus
} from '../../../../../shared/dto/listing'
import { useLoader } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import { useBadgesStore } from '../../../stores/badges.store'
import { useItemBriefsStore } from '../../../stores/item-briefs.store'
import { useSessionStore } from '../../../stores/session.store'
import type { HeroCounter } from '../components/HomeHero.vue'
import type { RecentWork } from '../components/RecentWorks.vue'
import { homeApi } from '../home-api'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface HomeTodo {
  readonly key: string
  readonly tone: 'info' | 'warning' | 'success' | 'error'
  readonly text: string
  readonly to: { name: string; query?: Record<string, string> }
}

export interface HomeStat {
  readonly key: string
  readonly label: string
  readonly hint: string
  readonly value: string
  readonly delta: string
  readonly down: boolean
  readonly trend?: readonly number[]
}

const RECENT = 6
const TREND_MONTH_DAYS = 30
const TREND_RECENT_DAYS = 14
const STATUS_TONE: Partial<Record<ListingStatus, string>> = {
  online: 'success',
  accepted: 'success',
  rejected: 'error',
  reviewing: 'info',
  draft: 'warning',
  scheduled: 'warning'
}

function recentDateRange(days: number): AnalyticsDateRange {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days)
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  return { from: formatDate(start), to: formatDate(end) }
}

function seriesOf(
  rows: readonly AnalyticsDaySum[] | null,
  field: 'diamonds' | 'downloads',
  tail?: number
): readonly number[] | undefined {
  if (!rows || rows.length < 2) return undefined
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date))
  const sliced = tail ? sorted.slice(-tail) : sorted
  return sliced.length >= 2 ? sliced.map((row) => row.values[field]) : undefined
}

function buildHomeStats(
  analysis: SquareView['analysis'] | undefined,
  rows: readonly AnalyticsDaySum[] | null,
  t: Translate
): HomeStat[] {
  const metric = (spec: {
    key: string
    m: SquareMetric | undefined
    ref: string
    trend?: readonly number[]
  }): HomeStat => ({
    key: spec.key,
    label: t(`home.stats.${spec.key}`),
    hint: t(spec.ref),
    // 数据开关关闭时网页端显示“00”，这里显示占位符
    value: spec.m ? spec.m.value.toLocaleString() : '—',
    delta: spec.m ? t(`home.trend.${spec.m.trend}`, { n: spec.m.reference.toLocaleString() }) : '',
    down: spec.m?.trend === 'down',
    trend: spec.m ? spec.trend : undefined
  })
  return [
    metric({
      key: 'monthDiamond',
      m: analysis?.monthDiamond,
      ref: 'home.ref.lastMonth',
      trend: seriesOf(rows, 'diamonds')
    }),
    metric({
      key: 'dayDiamond',
      m: analysis?.dayDiamond,
      ref: 'home.ref.avg14',
      trend: seriesOf(rows, 'diamonds', TREND_RECENT_DAYS)
    }),
    metric({
      key: 'monthDownload',
      m: analysis?.monthDownload,
      ref: 'home.ref.lastMonth',
      trend: seriesOf(rows, 'downloads')
    }),
    metric({
      key: 'dayDownload',
      m: analysis?.dayDownload,
      ref: 'home.ref.avg14',
      trend: seriesOf(rows, 'downloads', TREND_RECENT_DAYS)
    })
  ]
}

/**
 * 首页数据：广场（轮播、最新数据）、新闻、近期日汇总折线、组件计数与最近作品，各自独立加载，一处失败不影响其他卡片；
 * 提醒与侧栏共用 badges store。切换账号时清空后重新读取。
 */
export function useHome() {
  const { t } = useI18n()
  const session = useSessionStore()
  const briefs = useItemBriefsStore()
  const badges = useBadgesStore()
  const square = useLoader(() => homeApi.square())
  const news = useLoader(() => homeApi.news())
  const counts = useLoader(() => homeApi.counts())
  const recent = useLoader(() => homeApi.recent(RECENT))
  const daySums = useLoader(() => homeApi.daySums(recentDateRange(TREND_MONTH_DAYS)))

  const stats = computed<HomeStat[]>(() =>
    buildHomeStats(square.data.value?.analysis, daySums.data.value, t)
  )
  const todos = computed<HomeTodo[]>(() => [
    ...listingTodos(counts.data.value, t),
    ...badgeTodos(badges.badges, t)
  ])
  const counters = computed(() => toCounters(counts.data.value, badges.badges.unreadMail, t))
  const works = computed<RecentWork[] | null>(() => {
    const rows = recent.data.value
    return rows ? rows.items.map((r) => toWork(r, briefs.get(r.id), t)) : null
  })

  const accountKey = computed(() => session.view?.activeId ?? null)
  const canLoadTrend = computed(() =>
    Boolean(
      accountKey.value && square.data.value?.dataAnalysisVisible && square.data.value?.analysis
    )
  )

  watch(
    () => recent.data.value?.items.map((r) => r.id) ?? [],
    (ids) => void briefs.ensure(ids)
  )
  watch(
    accountKey,
    (key) => {
      for (const loader of [square, news, counts, recent, daySums]) {
        loader.reset()
        if (key && loader !== daySums) void loader.load()
      }
      // 有账号时顺带刷新提醒，与侧栏显示的一致
      if (key) void badges.refresh()
    },
    { immediate: true }
  )
  watch(
    canLoadTrend,
    (ready) => {
      if (ready && !daySums.data.value && !daySums.loading.value) void daySums.load()
    },
    { immediate: true }
  )

  return { accountKey, square, news, stats, todos, counters, works }
}

function toCounters(c: ListingCounts | null, unread: number | null, t: Translate): HeroCounter[] {
  const counter = (key: string, value: number | null, tone: string): HeroCounter => ({
    key,
    label: t(`home.counters.${key}`),
    value,
    tone
  })
  return [
    counter('online', c?.statuses.online ?? null, 'success'),
    counter('reviewing', c?.statuses.reviewing ?? null, 'info'),
    counter('mail', unread, 'warning')
  ]
}

function toWork(r: ListingRowView, brief: ItemBrief | null, t: Translate): RecentWork {
  const rawType = brief?.typeName ?? ''
  const typeName =
    rawType.toLowerCase() === 'add_ons' || rawType.toLowerCase() === 'addon'
      ? t('listing.types.addon')
      : rawType
  return {
    id: r.id,
    name: r.name,
    iconUrl: brief?.iconUrl ?? '',
    statusLabel: t(`listing.status.${r.status}`),
    statusTone: STATUS_TONE[r.status] ?? 'text-3',
    typeName,
    time: r.submittedAt ? new Date(r.submittedAt).toLocaleDateString() : ''
  }
}

function listingTodos(c: ListingCounts | null, t: Translate): HomeTodo[] {
  const list: HomeTodo[] = []
  const rejected = c?.statuses.rejected ?? 0
  const draft = c?.statuses.draft ?? 0
  if (rejected > 0) {
    const to = { name: 'listing', query: { status: 'rejected' } }
    list.push({
      key: 'rejected',
      tone: 'error',
      text: t('home.todo.rejected', { n: rejected }),
      to
    })
  }
  if (draft > 0) {
    const to = { name: 'listing', query: { status: 'draft' } }
    list.push({ key: 'draft', tone: 'warning', text: t('home.todo.draft', { n: draft }), to })
  }
  return list
}

function badgeTodos(b: CommunityBadges | null, t: Translate): HomeTodo[] {
  if (!b) return []
  const list: HomeTodo[] = []
  if (b.unreadMail > 0) {
    const to = { name: 'messages' }
    list.push({ key: 'mail', tone: 'warning', text: t('home.todo.mail', { n: b.unreadMail }), to })
  }
  if (b.reviewActivity) {
    const to = { name: 'platformFeatures', query: { tab: 'moduleActivity' } }
    list.push({ key: 'activity', tone: 'info', text: t('home.todo.activity'), to })
  }
  if (b.creditPoint) {
    const to = { name: 'developer', query: { tab: 'credit' } }
    list.push({ key: 'credit', tone: 'info', text: t('home.todo.credit'), to })
  }
  if (b.wishlistAnalysis) {
    const to = { name: 'analytics', query: { cat: 'pe', page: 'wishlist' } }
    list.push({ key: 'wishlist', tone: 'success', text: t('home.todo.wishlist'), to })
  }
  return list
}
