import { reactive, ref } from 'vue'
import type {
  ListingFilterStatus,
  ListingQuery,
  ListingSort
} from '../../../../../shared/dto/listing'
import { useLoader } from '../../../composables/use-request'
import { readStorageJson, writeStorageJson } from '../../../lib/web-storage'
import { useSessionStore } from '../../../stores/session.store'
import { listingApi } from '../../../domains/listing/listing-api'

export type StatusOption = ListingFilterStatus | 'all'
type TypeOption = number | 'all'

export interface ListingFilters {
  keyword: string
  statuses: StatusOption[]
  types: TypeOption[]
  playPlan: boolean | null
}

const PAGE_SIZE = 10

interface Saved {
  readonly filters: ListingFilters
  readonly page: number
}

/** 筛选与页码按账号在本次运行内保留，从详情返回列表时恢复。 */
const restore = (key: string): Saved | null => readStorageJson<Saved>(key, { area: 'session' })
const persist = (key: string, saved: Saved): void =>
  writeStorageJson(key, saved, { area: 'session' })

const picked = <T>(values: readonly (T | 'all')[]): T[] =>
  values.includes('all') ? [] : (values.filter((v) => v !== 'all') as T[])

const noFilters = (): ListingFilters => ({ keyword: '', statuses: [], types: [], playPlan: null })

export function useListingQuery() {
  const session = useSessionStore()
  const storageKey = (): string => `nw.listing.${session.view?.activeId ?? 'none'}.query`
  const saved = restore(storageKey())
  const filters = reactive<ListingFilters>(saved?.filters ?? noFilters())
  const page = ref(saved?.page ?? 1)
  const sort = ref<ListingSort | null>(null)
  /** 模组池档位列只在上次请求筛选了“已加入畅玩计划”时显示。 */
  const showRating = ref(false)

  const toQuery = (): ListingQuery => ({
    start: (page.value - 1) * PAGE_SIZE,
    span: PAGE_SIZE,
    keyword: filters.keyword,
    statuses: picked(filters.statuses),
    types: picked(filters.types),
    playPlan: filters.playPlan,
    sort: sort.value
  })
  const loader = useLoader(() => listingApi.list(toQuery()))

  async function load(): Promise<void> {
    showRating.value = filters.playPlan === true
    persist(storageKey(), { filters: { ...filters }, page: page.value })
    await loader.load()
  }

  /** 切换账号：换成该账号保存的筛选与页码，丢弃上一个账号的列表。 */
  function reset(): void {
    const next = restore(storageKey())
    Object.assign(filters, next?.filters ?? noFilters())
    page.value = next?.page ?? 1
    sort.value = null
    loader.reset()
  }

  return {
    filters,
    page,
    sort,
    showRating,
    failed: loader.failed,
    pageSize: PAGE_SIZE,
    data: loader.data,
    loading: loader.loading,
    load,
    reset,
    search: () => {
      page.value = 1
      void load()
    },
    setPage: (value: number) => {
      page.value = value
      void load()
    },
    setSort: (value: ListingSort | null) => {
      sort.value = value
      page.value = 1
      void load()
    }
  }
}
