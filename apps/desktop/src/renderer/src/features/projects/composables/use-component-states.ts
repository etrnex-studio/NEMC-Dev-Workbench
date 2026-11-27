import { isOk } from '@workbench/shared'
import { computed, shallowRef, watch, type Ref } from 'vue'
import type { ItemBrief, ListingStatus } from '../../../../../shared/dto/listing'
import type { ProjectBindingView } from '../../../../../shared/dto/projects'
import { listingApi } from '../../../domains/listing/listing-api'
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
  const ids = computed(() => bindings.value.map((b) => b.componentId))
  const info = usePlatformInfo(ids)
  const briefs = shallowRef<ReadonlyMap<string, ItemBrief>>(new Map())

  async function loadBriefs(list: readonly string[]): Promise<void> {
    if (!list.length) return
    const result = await listingApi.briefs([...list])
    if (isOk(result)) briefs.value = new Map(result.value.map((b) => [b.id, b]))
  }
  watch(ids, (list) => void loadBriefs(list), { immediate: true })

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

  return { states, refresh: info.refresh }
}
