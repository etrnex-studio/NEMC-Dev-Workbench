import { isOk } from '@workbench/shared'
import { onActivated, onMounted, shallowRef } from 'vue'
import type { ProjectLinkView } from '../../../../../shared/dto/projects'
import { listingApi } from '../../../domains/listing/listing-api'

/** 平台组件 ID → 关联的本地项目；进入页面时读取，失败时不显示关联标记。 */
export function useProjectLinks() {
  const links = shallowRef<Readonly<Record<string, ProjectLinkView[]>>>({})

  async function load(): Promise<void> {
    const result = await listingApi.projectLinks()
    if (isOk(result)) links.value = result.value
  }

  // 缓存的页面在首次挂载后也会触发 activated，跳过这一次，避免重复读取
  let justMounted = false
  onMounted(() => {
    justMounted = true
    void load()
  })
  onActivated(() => {
    if (!justMounted) void load()
    justMounted = false
  })
  return { links }
}
