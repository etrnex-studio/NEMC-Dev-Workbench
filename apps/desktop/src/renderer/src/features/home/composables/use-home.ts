import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CommunityBadges, SquareMetric } from '../../../../../shared/dto/community'
import type {
  ItemBrief,
  ListingCounts,
  ListingRowView,
  ListingStatus
} from '../../../../../shared/dto/listing'
import { useLoader } from '../../../composables/use-request'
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
  readonly value: string
  readonly delta: string
  readonly down: boolean
}

const RECENT = 6
const STATUS_TONE: Partial<Record<ListingStatus, string>> = {
  online: 'success',
  accepted: 'success',
  rejected: 'error',
  reviewing: 'info',
  draft: 'warning',
  scheduled: 'warning'
}

/**
 * 首页数据：广场（轮播、最新数据）、新闻、组件计数与最近作品，各自独立加载，一处失败不影响其他卡片；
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

  const metric = (key: string, m: SquareMetric | undefined, ref: string): HomeStat => ({
    key,
    label: t(`home.stats.${key}`),
    // 数据开关关闭时网页端显示“00”，这里显示占位符
    value: m ? m.value.toLocaleString() : '—',
    delta: m ? t(`home.trend.${m.trend}`, { ref: t(ref), n: m.reference.toLocaleString() }) : '',
    down: m?.trend === 'down'
  })
  const stats = computed<HomeStat[]>(() => {
    const a = square.data.value?.analysis ?? undefined
    return [
      metric('monthDiamond', a?.monthDiamond, 'home.ref.lastMonth'),
      metric('dayDiamond', a?.dayDiamond, 'home.ref.avg14'),
      metric('monthDownload', a?.monthDownload, 'home.ref.lastMonth'),
      metric('dayDownload', a?.dayDownload, 'home.ref.avg14')
    ]
  })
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

  watch(
    () => recent.data.value?.items.map((r) => r.id) ?? [],
    (ids) => void briefs.ensure(ids)
  )
  watch(
    accountKey,
    (key) => {
      for (const loader of [square, news, counts, recent]) {
        loader.reset()
        if (key) void loader.load()
      }
      // 有账号时顺带刷新提醒，与侧栏显示的一致
      if (key) void badges.refresh()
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
  return {
    id: r.id,
    name: r.name,
    iconUrl: brief?.iconUrl ?? '',
    statusLabel: t(`listing.status.${r.status}`),
    statusTone: STATUS_TONE[r.status] ?? 'text-3',
    typeName: brief?.typeName ?? '',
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
