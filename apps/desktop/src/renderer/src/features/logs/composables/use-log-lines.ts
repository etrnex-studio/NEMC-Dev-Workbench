import { isOk } from '@workbench/shared'
import { onBeforeUnmount, shallowRef, triggerRef, watch, type Ref } from 'vue'
import type { LogChunk } from '../../../../../shared/dto/logs'
import { subscribe } from '../../../ipc/client'
import { classify, type ShownLine } from '../log-filter'
import { logsApi } from '../logs-api'

/** 每个来源在界面里保留的行数（主进程的完整内容在日志文件里）。 */
const KEEP = 50_000

interface Cache {
  lines: ShownLine[]
  next: number
  dropped: number
  loaded: boolean
}

/**
 * 各来源的日志行：第一次查看时按游标读完已有内容，之后接收主进程推送的新行；
 * 切换来源时保留其他来源的缓存（断开的实例不清空）。
 */
export function useLogLines(selectedId: Ref<string | null>) {
  const caches = new Map<string, Cache>()
  const current = shallowRef<Cache | null>(null)

  function append(cache: Cache, chunk: Pick<LogChunk, 'lines' | 'next'>): void {
    const fresh = chunk.lines.filter((l) => l.seq > cache.next)
    if (fresh.length === 0) return
    const classified = classify(fresh, cache.lines.at(-1)?.level ?? null)
    cache.lines.push(...classified)
    if (cache.lines.length > KEEP) cache.lines.splice(0, cache.lines.length - KEEP)
    cache.next = Math.max(cache.next, chunk.next)
  }

  async function load(id: string): Promise<void> {
    const cache = caches.get(id) ?? { lines: [], next: 0, dropped: 0, loaded: false }
    caches.set(id, cache)
    for (let guard = 0; guard < 40 && !cache.loaded; guard += 1) {
      const chunk = await logsApi.read(id, cache.next)
      if (!isOk(chunk)) break
      if (cache.next === 0) cache.dropped = chunk.value.dropped
      append(cache, chunk.value)
      if (chunk.value.lines.length === 0) cache.loaded = true
    }
    if (selectedId.value === id) {
      current.value = cache
      triggerRef(current)
    }
  }

  const off = subscribe('logs:appended', (chunk) => {
    const cache = caches.get(chunk.sourceId)
    if (!cache?.loaded) return
    append(cache, chunk)
    if (selectedId.value === chunk.sourceId) triggerRef(current)
  })
  onBeforeUnmount(off)

  watch(
    selectedId,
    (id) => {
      current.value = id ? (caches.get(id) ?? null) : null
      if (id) void load(id)
    },
    { immediate: true }
  )

  /** 只清空界面里的显示，不影响日志文件；之后的新行照常追加。 */
  function clearView(): void {
    if (!current.value) return
    current.value.lines = []
    triggerRef(current)
  }

  return { current, clearView, forget: (id: string) => void caches.delete(id) }
}
