/** 文档收藏：列表由主进程保存，读取目录时会清掉官网已删除的页面，所以目录加载后重新读取。 */
import { computed, shallowRef, watch, type Ref, type WatchSource } from 'vue'
import type { DocFavorite, DocsSection } from '../../../../../shared/dto/devdocs'
import { useRequest } from '../../../composables/use-request'
import { devdocsApi } from '../devdocs-api'

/** 文档页的当前位置：部分、当前页与目录（目录变化时重新读取收藏）。 */
interface DocsPosition {
  readonly section: Ref<DocsSection>
  readonly currentPath: Ref<string | null>
  readonly catalog: WatchSource<unknown>
}

export function useFavorites(docs: DocsPosition) {
  const { run } = useRequest()
  const items = shallowRef<DocFavorite[]>([])

  async function load(): Promise<void> {
    items.value = (await run(() => devdocsApi.favorites())) ?? items.value
  }

  async function toggle(section: DocsSection, path: string, on: boolean): Promise<void> {
    const next = await run(() => devdocsApi.favorite(section, path, on))
    if (next) items.value = next
  }

  /** 收藏或取消收藏当前页。 */
  function toggleCurrent(on: boolean): void {
    const path = docs.currentPath.value
    if (path) void toggle(docs.section.value, path, on)
  }

  watch(docs.catalog, () => void load(), { immediate: true })

  const count = computed(() => items.value.length)
  const current = computed(() =>
    items.value.some((f) => f.section === docs.section.value && f.path === docs.currentPath.value)
  )
  const inSection = computed(() => items.value.filter((f) => f.section === docs.section.value))

  return { items, count, current, inSection, toggle, toggleCurrent }
}
