import { isOk } from '@workbench/shared'
import { onScopeDispose, shallowRef, watch, type Ref } from 'vue'
import type { LogChunk } from '../../../../../shared/dto/logs'
import { subscribe } from '../../../ipc/client'
import { classify, type ShownLine } from '../log-filter'
import { logsApi } from '../logs-api'

/** 每个来源在界面里保留的行数（主进程的完整内容在日志文件里）。 */
const KEEP = 20_000
const MAX_CACHED_SOURCES = 6

interface Cache {
  lines: readonly ShownLine[]
  next: number
  dropped: number
  loaded: boolean
  loading: boolean
  pending: LogChunk[]
}

interface LogViewState {
  readonly lines: readonly ShownLine[]
  readonly dropped: number
}

const snapshotOf = (cache: Cache): LogViewState => ({ lines: cache.lines, dropped: cache.dropped })

function emptyCache(): Cache {
  return { lines: [], next: 0, dropped: 0, loaded: false, loading: false, pending: [] }
}

/** 追加新行并生成新数组引用，避免 Vue 3.5 computed 按引用判等吞掉增量更新。 */
function appendLines(cache: Cache, chunk: Pick<LogChunk, 'lines' | 'next'>): boolean {
  const fresh = chunk.lines.filter((l) => l.seq > cache.next)
  if (fresh.length === 0) return false
  const classified = classify(fresh, cache.lines.at(-1)?.level ?? null)
  const merged = cache.lines.concat(classified)
  cache.lines = merged.length > KEEP ? merged.slice(merged.length - KEEP) : merged
  cache.next = Math.max(cache.next, chunk.next)
  return true
}

async function fetchInitial(id: string, cache: Cache): Promise<void> {
  cache.loading = true
  try {
    for (let guard = 0; guard < 40 && !cache.loaded; guard += 1) {
      const chunk = await logsApi.read(id, cache.next)
      if (!isOk(chunk)) break
      if (cache.next === 0) cache.dropped = chunk.value.dropped
      appendLines(cache, chunk.value)
      if (chunk.value.lines.length === 0) cache.loaded = true
    }
    if (cache.loaded) {
      for (const buffered of cache.pending.splice(0)) appendLines(cache, buffered)
    }
  } finally {
    cache.loading = false
  }
}

/**
 * 各来源的日志行：第一次查看时按游标读完已有内容，之后接收主进程推送的新行；
 * 切换来源时保留其他来源的缓存（断开的实例不清空）。
 */
export function useLogLines(selectedId: Ref<string | null>) {
  const caches = new Map<string, Cache>()
  const current = shallowRef<LogViewState | null>(null)

  const publish = (id: string, cache: Cache): void => {
    if (selectedId.value === id) current.value = snapshotOf(cache)
  }

  function touchCache(id: string, cache: Cache): void {
    caches.delete(id)
    caches.set(id, cache)
    while (caches.size > MAX_CACHED_SOURCES) {
      let evicted = false
      for (const oldId of caches.keys()) {
        if (oldId === selectedId.value || oldId === id) continue
        caches.delete(oldId)
        evicted = true
        break
      }
      if (!evicted) break
    }
  }

  async function load(id: string): Promise<void> {
    let cache = caches.get(id)
    if (!cache) cache = emptyCache()
    touchCache(id, cache)
    if (!cache.loaded && !cache.loading) await fetchInitial(id, cache)
    publish(id, cache)
  }

  const off = subscribe('logs:appended', (chunk) => {
    const cache = caches.get(chunk.sourceId)
    if (!cache) return
    if (!cache.loaded) return void cache.pending.push(chunk)
    if (appendLines(cache, chunk)) publish(chunk.sourceId, cache)
  })
  onScopeDispose(off)

  watch(
    selectedId,
    (id) => {
      const cached = id ? caches.get(id) : undefined
      current.value = cached ? snapshotOf(cached) : null
      if (id) void load(id)
    },
    { immediate: true }
  )

  /** 只清空界面里的显示，不影响日志文件；之后的新行照常追加。 */
  function clearView(): void {
    const id = selectedId.value
    const cache = id ? caches.get(id) : undefined
    if (!cache) return
    cache.lines = []
    current.value = snapshotOf(cache)
  }

  function forget(id: string): void {
    caches.delete(id)
    if (selectedId.value === id) current.value = null
  }

  return { current, clearView, forget }
}
