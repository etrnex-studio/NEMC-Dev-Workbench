import { ok, type Result } from '@workbench/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import type { ListingQuery } from '../../../../../shared/dto/listing'
import {
  buildDeveloperItemOptions,
  filterDeveloperItems,
  mergeDeveloperItems,
  type DeveloperItemOption
} from './developer-item-select'
import { SEARCH_DEBOUNCE_MS, useDeveloperItemSelect } from './use-developer-item-select'

const SAMPLE: readonly DeveloperItemOption[] = [
  { id: '4660123456', name: 'MEI 拼音搜索', status: 'online' },
  { id: '4660987654', name: 'SkyBlue Tech' },
  { id: '4660555555', name: '末影网络', status: 'online' }
]

interface PendingPage {
  readonly query: ListingQuery
  readonly resolve: (result: Result<{ readonly items: readonly DeveloperItemOption[] }>) => void
}

function createPendingList() {
  const requests: PendingPage[] = []
  const listItems = vi.fn(
    (query: ListingQuery) =>
      new Promise<Result<{ readonly items: readonly DeveloperItemOption[] }>>((resolve) => {
        requests.push({ query, resolve })
      })
  )
  return { requests, listItems }
}

async function flushAsync(): Promise<void> {
  await Promise.resolve()
  await nextTick()
  await Promise.resolve()
}

describe('developer-item-select', () => {
  it('按 ID 去重合并候选，保留前者顺序与内容', () => {
    const merged = mergeDeveloperItems(
      [{ id: '4660123456', name: '新名称', status: 'online' }],
      SAMPLE
    )
    expect(merged.map((x) => x.id)).toEqual(['4660123456', '4660987654', '4660555555'])
    expect(merged[0]?.name).toBe('新名称')
  })

  it('同时支持按模组名称与按模组 ID 匹配', () => {
    expect(filterDeveloperItems(SAMPLE, 'skyblue').map((x) => x.id)).toEqual(['4660987654'])
    expect(filterDeveloperItems(SAMPLE, '9876').map((x) => x.id)).toEqual(['4660987654'])
    expect(filterDeveloperItems(SAMPLE, '拼音').map((x) => x.id)).toEqual(['4660123456'])
  })

  it('输入未命中列表的纯数字 ID 时补充手动候选项，并在列表中保留已选值', () => {
    const opts = buildDeveloperItemOptions(SAMPLE, {
      query: '4660999999',
      selectedId: '4660123456',
      allowManualId: true,
      manualLabel: (id) => `使用 ID ${id}`
    })
    expect(opts.map((o) => ({ value: o.value, manual: o.manual }))).toEqual([
      { value: '4660123456', manual: false },
      { value: '4660999999', manual: true }
    ])
  })

  it('输入非数字关键词且无命中时不生成手动 ID 选项', () => {
    const opts = buildDeveloperItemOptions(SAMPLE, {
      query: '不存在的作品',
      selectedId: '',
      allowManualId: true,
      manualLabel: (id) => `使用 ID ${id}`
    })
    expect(opts).toEqual([])
  })
})

describe('useDeveloperItemSelect', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('清空搜索词时取消加载态并丢弃在途远程搜索结果', async () => {
    const { requests, listItems } = createPendingList()
    const scope = effectScope()
    const select = scope.run(() =>
      useDeveloperItemSelect({
        statuses: () => [],
        types: () => [],
        selectedId: () => '',
        allowManualId: () => true,
        manualLabel: (id) => id,
        accountId: () => 'acc-1',
        onSelect: () => undefined,
        listItems
      })
    )!

    select.onSearch('末影')
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
    expect(requests).toHaveLength(1)
    expect(select.loading.value).toBe(true)

    select.onSearch('   ')
    expect(select.loading.value).toBe(false)

    requests[0]!.resolve(ok({ items: [{ id: '4660555555', name: '末影网络' }] }))
    await flushAsync()

    expect(select.loading.value).toBe(false)
    expect(select.options.value).toEqual([])
    scope.stop()
  })

  it('筛选条件变化时取消防抖与在途请求，避免旧过滤结果污染缓存', async () => {
    const { requests, listItems } = createPendingList()
    const statuses = ref<ListingQuery['statuses']>(['online'])
    const types = ref<readonly number[]>([1])
    const scope = effectScope()
    const select = scope.run(() =>
      useDeveloperItemSelect({
        statuses: () => statuses.value,
        types: () => types.value,
        selectedId: () => '',
        allowManualId: () => true,
        manualLabel: (id) => id,
        accountId: () => 'acc-1',
        onSelect: () => undefined,
        listItems
      })
    )!

    select.onDropdownShow(true)
    expect(requests).toHaveLength(1)
    expect(select.loading.value).toBe(true)

    select.onSearch('旧关键词')
    statuses.value = ['draft']
    await nextTick()

    expect(select.loading.value).toBe(false)
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
    expect(requests).toHaveLength(1)

    requests[0]!.resolve(ok({ items: [{ id: '1001', name: '旧过滤条目' }] }))
    await flushAsync()
    expect(select.options.value).toEqual([])

    select.onDropdownShow(true)
    expect(requests).toHaveLength(2)
    expect(requests[1]!.query.statuses).toEqual(['draft'])
    requests[1]!.resolve(ok({ items: [{ id: '2002', name: '新过滤条目' }] }))
    await flushAsync()
    expect(select.options.value.map((o) => o.value)).toEqual(['2002'])
    scope.stop()
  })

  it('关闭下拉框或选中条目时清除未触发的搜索防抖定时器', async () => {
    const { requests, listItems } = createPendingList()
    const onSelect = vi.fn()
    const scope = effectScope()
    const select = scope.run(() =>
      useDeveloperItemSelect({
        statuses: () => [],
        types: () => [],
        selectedId: () => '',
        allowManualId: () => true,
        manualLabel: (id) => id,
        accountId: () => 'acc-1',
        onSelect,
        listItems
      })
    )!

    select.onSearch('防抖关闭')
    select.onDropdownShow(false)
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
    expect(requests).toHaveLength(0)

    select.onSearch('4660999999')
    select.onUpdateValue('4660999999')
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
    expect(requests).toHaveLength(0)
    expect(onSelect).toHaveBeenCalledWith('4660999999', null)
    scope.stop()
  })

  it('切换账号时清空缓存、取消防抖并丢弃旧账号的在途响应', async () => {
    const { requests, listItems } = createPendingList()
    const accountId = ref<string | null>('acc-1')
    const scope = effectScope()
    const select = scope.run(() =>
      useDeveloperItemSelect({
        statuses: () => [],
        types: () => [],
        selectedId: () => '',
        allowManualId: () => true,
        manualLabel: (id) => id,
        accountId: () => accountId.value,
        onSelect: () => undefined,
        listItems
      })
    )!

    select.onDropdownShow(true)
    expect(requests).toHaveLength(1)
    requests[0]!.resolve(ok({ items: [{ id: '1001', name: '账号一模组' }] }))
    await flushAsync()
    expect(select.options.value.map((o) => o.value)).toEqual(['1001'])

    select.onSearch('账号一搜索')
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
    expect(requests).toHaveLength(2)
    expect(select.loading.value).toBe(true)

    accountId.value = 'acc-2'
    await nextTick()

    expect(select.loading.value).toBe(false)
    expect(select.options.value).toEqual([])

    requests[1]!.resolve(ok({ items: [{ id: '1002', name: '旧账号滞后结果' }] }))
    await flushAsync()
    expect(select.options.value).toEqual([])

    select.onDropdownShow(true)
    expect(requests).toHaveLength(3)
    requests[2]!.resolve(ok({ items: [{ id: '2001', name: '账号二模组' }] }))
    await flushAsync()
    expect(select.options.value.map((o) => o.value)).toEqual(['2001'])
    scope.stop()
  })
})
