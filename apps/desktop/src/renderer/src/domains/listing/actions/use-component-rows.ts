import { computed, watch, type Ref } from 'vue'
import { useLoader } from '../../../composables/use-request'
import { useSessionStore } from '../../../stores/session.store'
import { listingApi } from '../listing-api'

/**
 * 指定组件在上架列表中的行与页面配置（项目平台页用，操作规则与上架管理相同）。
 * 组件或账号变化时清空后重新读取；不属于当前账号的组件没有行。
 */
export function useComponentRows(ids: Ref<readonly string[]>) {
  const session = useSessionStore()
  const accountKey = computed(() => session.view?.activeId ?? null)
  const context = useLoader(() => listingApi.context())
  const rows = useLoader(() => listingApi.rows([...ids.value]))
  const byId = computed(() => new Map((rows.data.value ?? []).map((row) => [row.id, row])))

  const refresh = (): void => void (ids.value.length ? rows.load() : rows.reset())
  const refreshContext = (): void => void context.load()

  watch(
    [() => ids.value.join(','), accountKey],
    () => {
      rows.reset()
      context.reset()
      if (!ids.value.length || !accountKey.value) return
      refresh()
      refreshContext()
    },
    { immediate: true }
  )

  return { context: context.data, byId, loading: rows.loading, refresh, refreshContext }
}
