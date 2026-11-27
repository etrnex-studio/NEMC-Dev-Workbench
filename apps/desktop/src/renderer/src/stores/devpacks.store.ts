import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import { isOk, type Result } from '@workbench/shared'
import type { DevPacksOverview } from '../../../shared/dto/devpacks'
import { invoke } from '../ipc/invoke'

/** 开发包概览：侧栏提示与开发包页共用；页面操作后用 set 写入主进程返回的最新结果。 */
export const useDevPacksStore = defineStore('devpacks', () => {
  const overview = shallowRef<DevPacksOverview | null>(null)
  const hint = computed(() => overview.value?.hint ?? null)

  async function refresh(): Promise<Result<DevPacksOverview>> {
    const result = await invoke('devpacks:overview', null)
    if (isOk(result)) overview.value = result.value
    return result
  }

  function set(next: DevPacksOverview): void {
    overview.value = next
  }

  return { overview, hint, refresh, set }
})
