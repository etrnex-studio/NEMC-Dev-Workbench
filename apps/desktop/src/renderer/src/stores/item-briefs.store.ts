import { defineStore } from 'pinia'
import { shallowRef, watch } from 'vue'
import { isOk } from '@workbench/shared'
import type { ItemBrief } from '../../../shared/dto/listing'
import { invoke } from '../ipc/invoke'
import { useSessionStore } from './session.store'

// 主进程每次最多接受 30 个 ID
const BATCH = 30

/**
 * 组件简要信息（图标、类别、状态）：上架管理的缩略图、首页最近作品与单组件数据页共用。
 * 已请求过的 ID 不再重复请求；切换账号时清空。
 */
export const useItemBriefsStore = defineStore('item-briefs', () => {
  const session = useSessionStore()
  const briefs = shallowRef<ReadonlyMap<string, ItemBrief>>(new Map())
  const requested = new Set<string>()
  // 切换账号前发出的批次回来时丢弃
  let generation = 0

  watch(
    () => session.active?.id,
    () => {
      generation += 1
      briefs.value = new Map()
      requested.clear()
    }
  )

  async function ensure(ids: readonly string[]): Promise<void> {
    if (!session.view?.activeId) return
    const current = generation
    const wanted = [...new Set(ids)].filter((id) => id && !requested.has(id))
    for (const id of wanted) requested.add(id)
    for (let i = 0; i < wanted.length; i += BATCH) {
      const batch = wanted.slice(i, i + BATCH)
      const result = await invoke('listing:briefs', { ids: batch })
      if (current !== generation) return
      // 失败的一批下次还可以重试
      if (!isOk(result)) {
        for (const id of batch) requested.delete(id)
        continue
      }
      const next = new Map(briefs.value)
      for (const brief of result.value) next.set(brief.id, brief)
      briefs.value = next
    }
  }

  return { briefs, ensure, get: (id: string) => briefs.value.get(id) ?? null }
})
