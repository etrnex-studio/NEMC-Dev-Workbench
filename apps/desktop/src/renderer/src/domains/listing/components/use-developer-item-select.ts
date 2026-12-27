/** 开发者模组选择器的异步加载、防抖检索与账号/筛选条件缓存隔离。 */
import { isOk, type Result } from '@workbench/shared'
import { computed, onScopeDispose, ref, shallowRef, watch, type Ref, type ShallowRef } from 'vue'
import type { ListingQuery } from '../../../../../shared/dto/listing'
import { listingApi } from '../listing-api'
import {
  buildDeveloperItemOptions,
  mergeDeveloperItems,
  type DeveloperItemOption,
  type DeveloperSelectOption
} from './developer-item-select'

const INITIAL_SPAN = 50
const SEARCH_SPAN = 20
export const SEARCH_DEBOUNCE_MS = 250

export interface UseDeveloperItemSelectInput {
  readonly statuses: () => ListingQuery['statuses']
  readonly types: () => readonly number[]
  readonly selectedId: () => string
  readonly allowManualId: () => boolean
  readonly manualLabel: (id: string) => string
  readonly accountId: () => string | null
  readonly onSelect: (nextId: string, matched: DeveloperItemOption | null) => void
  readonly listItems?: (
    query: ListingQuery
  ) => Promise<Result<{ readonly items: readonly DeveloperItemOption[] }>>
}

interface SelectRuntime {
  readonly baseItems: ShallowRef<readonly DeveloperItemOption[]>
  readonly remoteItems: ShallowRef<readonly DeveloperItemOption[]>
  readonly query: Ref<string>
  readonly loading: Ref<boolean>
  loadedBase: boolean
  token: number
  debounceTimer: ReturnType<typeof setTimeout> | undefined
}

function clearDebounce(rt: SelectRuntime): void {
  clearTimeout(rt.debounceTimer)
  rt.debounceTimer = undefined
}

function resetRuntimeCache(rt: SelectRuntime): void {
  clearDebounce(rt)
  ++rt.token
  rt.loadedBase = false
  rt.baseItems.value = []
  rt.remoteItems.value = []
  rt.query.value = ''
  rt.loading.value = false
}

async function fetchDeveloperPage(
  input: UseDeveloperItemSelectInput,
  keyword: string,
  span: number
): Promise<DeveloperItemOption[] | null> {
  const listItems = input.listItems ?? listingApi.list
  const result = await listItems({
    start: 0,
    span,
    keyword,
    statuses: [...input.statuses()],
    types: [...input.types()],
    playPlan: null,
    sort: null
  })
  if (!isOk(result)) return null
  return result.value.items.map((row) => ({ id: row.id, name: row.name, status: row.status }))
}

async function loadBaseItems(rt: SelectRuntime, input: UseDeveloperItemSelectInput): Promise<void> {
  if (rt.loadedBase || rt.loading.value) return
  const current = ++rt.token
  rt.loading.value = true
  try {
    const fetched = await fetchDeveloperPage(input, '', INITIAL_SPAN)
    if (current !== rt.token) return
    if (fetched) {
      rt.baseItems.value = fetched
      rt.loadedBase = true
    }
  } finally {
    if (current === rt.token) rt.loading.value = false
  }
}

async function loadRemoteSearch(
  rt: SelectRuntime,
  input: UseDeveloperItemSelectInput,
  raw: string
): Promise<void> {
  const trimmed = raw.trim()
  if (!trimmed) {
    ++rt.token
    rt.loading.value = false
    rt.remoteItems.value = []
    return
  }
  const current = ++rt.token
  rt.loading.value = true
  try {
    const fetched = await fetchDeveloperPage(input, trimmed, SEARCH_SPAN)
    if (current !== rt.token) return
    if (fetched) rt.remoteItems.value = fetched
  } finally {
    if (current === rt.token) rt.loading.value = false
  }
}

function createRuntime(): SelectRuntime {
  return {
    baseItems: shallowRef<readonly DeveloperItemOption[]>([]),
    remoteItems: shallowRef<readonly DeveloperItemOption[]>([]),
    query: ref(''),
    loading: ref(false),
    loadedBase: false,
    token: 0,
    debounceTimer: undefined
  }
}

export function useDeveloperItemSelect(input: UseDeveloperItemSelectInput) {
  const rt = createRuntime()

  const allItems = computed(() => mergeDeveloperItems(rt.remoteItems.value, rt.baseItems.value))

  const options = computed<DeveloperSelectOption[]>(() =>
    buildDeveloperItemOptions(allItems.value, {
      query: rt.query.value,
      selectedId: input.selectedId(),
      allowManualId: input.allowManualId(),
      manualLabel: input.manualLabel
    })
  )

  function onSearch(value: string): void {
    rt.query.value = value
    clearDebounce(rt)
    if (!value.trim()) {
      ++rt.token
      rt.loading.value = false
      rt.remoteItems.value = []
      return
    }
    rt.debounceTimer = setTimeout(() => void loadRemoteSearch(rt, input, value), SEARCH_DEBOUNCE_MS)
  }

  function onDropdownShow(show: boolean): void {
    clearDebounce(rt)
    if (show) void loadBaseItems(rt, input)
    else rt.query.value = ''
  }

  function onUpdateValue(value: string | null): void {
    clearDebounce(rt)
    const next = value ?? ''
    rt.query.value = ''
    const matched = next ? (allItems.value.find((item) => item.id === next) ?? null) : null
    input.onSelect(next, matched)
  }

  watch(
    () => [input.statuses(), input.types()],
    () => resetRuntimeCache(rt),
    { deep: true }
  )
  watch(input.accountId, () => resetRuntimeCache(rt))
  onScopeDispose(() => {
    clearDebounce(rt)
    ++rt.token
  })

  return {
    options,
    loading: rt.loading,
    onSearch,
    onDropdownShow,
    onUpdateValue
  }
}
