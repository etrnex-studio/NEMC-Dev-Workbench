import { isOk } from '@workbench/shared'
import { computed, shallowRef, watch, type Ref } from 'vue'
import { useItemBriefsStore } from '../../../stores/item-briefs.store'
import { useSessionStore } from '../../../stores/session.store'
import { listingApi } from '../../../domains/listing/listing-api'
import type { PlatformInfo, PlatformMap } from '../project-platform'

const CONCURRENCY = 4
const TTL_MS = 2 * 60_000

/** 本次运行内的缓存：账号与组件 ID → 结果与读取时间；切回项目页时不重复读取。 */
const cache = new Map<string, { info: PlatformInfo | null; at: number }>()

async function fetchOne(id: string): Promise<PlatformInfo | null> {
  const result = await listingApi.detail(id)
  if (!isOk(result)) return null
  const d = result.value
  return {
    componentId: id,
    status: d.status,
    version: d.version,
    playPlan: d.playPlan,
    category: d.type
  }
}

/**
 * 绑定组件的平台状态：读取组件详情（每次最多 4 个）；读取失败的组件记为 null（例如不属于当前账号）。
 * 切换账号时按新账号重新读取，旧账号的结果不再写回。
 */
export function usePlatformInfo(componentIds: Ref<readonly string[]>) {
  const session = useSessionStore()
  const briefsStore = useItemBriefsStore()
  const account = computed(() => session.view?.activeId ?? null)
  const map = shallowRef<PlatformMap>(new Map())
  let generation = 0

  async function load(ids: readonly string[], force = false): Promise<void> {
    const current = ++generation
    const scope = account.value
    if (!scope || !ids.length) return void (map.value = new Map())
    const key = (id: string): string => `${scope}:${id}`
    const now = Date.now()
    const todo = ids.filter((id) => force || (cache.get(key(id))?.at ?? 0) < now - TTL_MS)
    const known = (id: string) => cache.get(key(id))?.info ?? null
    let next = 0
    const worker = async () => {
      while (next < todo.length && current === generation) {
        const id = todo[next++] as string
        cache.set(key(id), { info: await fetchOne(id), at: Date.now() })
      }
    }
    map.value = new Map(ids.filter((id) => cache.has(key(id))).map((id) => [id, known(id)]))
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, todo.length) }, worker))
    if (current === generation) map.value = new Map(ids.map((id) => [id, known(id)]))
  }

  watch([componentIds, account], ([ids]) => void load(ids), { immediate: true })
  watch(
    () => briefsStore.lastInvalidated,
    ({ seq, ids }) => {
      const scope = account.value
      if (!seq || !scope) return
      if (!ids) {
        for (const k of [...cache.keys()]) {
          if (k.startsWith(`${scope}:`)) cache.delete(k)
        }
        if (componentIds.value.length) void load(componentIds.value)
        return
      }
      for (const id of ids) cache.delete(`${scope}:${id}`)
      if (componentIds.value.some((id) => ids.includes(id))) void load(componentIds.value)
    }
  )
  return { map, refresh: () => load(componentIds.value, true) }
}
