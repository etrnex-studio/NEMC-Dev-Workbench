import { isOk } from '@workbench/shared'
import { computed, shallowRef, watch, type Ref } from 'vue'
import type { ItemBrief, ListingStatus } from '../../../../../shared/dto/listing'
import type { ProjectBindingView } from '../../../../../shared/dto/projects'
import { listingApi } from '../../../domains/listing/listing-api'
import { useSessionStore } from '../../../stores/session.store'
import { usePlatformInfo } from './use-platform-info'

/** 项目关联的一个组件：名称与图标、平台状态（读取失败为 null）与绑定信息。 */
export interface ComponentState {
  readonly id: string
  readonly name: string
  readonly iconUrl: string
  readonly status: ListingStatus | null
  readonly version: string
  /** 平台资源类别（pri_type）；读取失败为 null。 */
  readonly category: number | null
  readonly binding: ProjectBindingView
}

/** 平台页用：关联组件的名称、图标与最新状态；refresh 强制重新读取状态（操作完成后）。 */
export function useComponentStates(bindings: Ref<readonly ProjectBindingView[]>) {
  const session = useSessionStore()
  const accountKey = computed(() => session.view?.activeId ?? null)
  const ids = computed(() => bindings.value.map((b) => b.componentId))
  const info = usePlatformInfo(ids)
  const briefs = shallowRef<ReadonlyMap<string, ItemBrief>>(new Map())
  let generation = 0

  async function loadBriefs(list: readonly string[], account: string | null): Promise<void> {
    const current = ++generation
    if (!account || !list.length) return void (briefs.value = new Map())
    const result = await listingApi.briefs([...list])
    if (isOk(result) && current === generation) {
      briefs.value = new Map(result.value.map((b) => [b.id, b]))
    }
  }
  watch([ids, accountKey], ([list, account]) => void loadBriefs(list, account), { immediate: true })

  const states = computed<ComponentState[]>(() =>
    bindings.value.map((binding) => {
      const id = binding.componentId
      const brief = briefs.value.get(id)
      const platform = info.map.value.get(id)
      return {
        id,
        name: brief?.name ?? id,
        iconUrl: brief?.iconUrl ?? '',
        status: platform?.status ?? null,
        version: platform?.version ?? '',
        category: platform?.category ?? null,
        binding
      }
    })
  )

  async function refresh(): Promise<void> {
    await Promise.all([info.refresh(), loadBriefs(ids.value, accountKey.value)])
  }

  return { states, refresh }
}
