/** 文档页的状态：当前部分、目录与当前页；部分、页面、小节与全文搜索都记在地址里，前进后退可用。 */
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { isOk } from '@workbench/shared'
import type {
  DocCatalogView,
  DocPageView,
  DocsSection,
  DocsSource
} from '../../../../../shared/dto/devdocs'
import { devdocsApi } from '../devdocs-api'
import { useRequest } from '../../../composables/use-request'
import { DOCS_SECTIONS, docsSourceOf } from '../markdown/links'
import { renderDoc } from '../markdown/render'
import { matchPage } from '../markdown/tree'

/** 打开页面后在页内查找的文字，并定位到它第几次出现（从 1 开始）。 */
interface FindTarget {
  readonly text: string
  readonly occurrence: number
}

interface DocTarget {
  readonly section?: DocsSection
  readonly path: string
  readonly anchor?: string | null
  readonly find?: FindTarget
}

const queryText = (value: unknown): string | null => (typeof value === 'string' ? value : null)

const SOURCE_PAIR: Readonly<Record<DocsSection, DocsSection>> = {
  'new-guide': 'mcguide',
  'new-mcguide': 'mcguide',
  'new-api': 'mcdocs',
  mcguide: 'new-guide',
  mcdocs: 'new-api',
  mconline: 'new-mcguide'
}

/** 地址中的部分、页面、小节与全文搜索，以及跳转。 */
function useDocsRoute() {
  const route = useRoute()
  const router = useRouter()
  const section = computed<DocsSection>(() => {
    const s = route.params['section']
    return DOCS_SECTIONS.find((key) => key === s) ?? 'new-guide'
  })
  const source = computed<DocsSource>(() => docsSourceOf(section.value))
  const pageQuery = computed(() => queryText(route.query['page']))
  const anchor = computed(() => queryText(route.query['h']))
  const textQuery = computed(() => queryText(route.query['q'])?.trim() || null)
  const findTarget = computed<FindTarget | null>(() => {
    const text = queryText(route.query['find'])
    return text ? { text, occurrence: Number(queryText(route.query['n'])) || 1 } : null
  })

  function open(target: DocTarget): void {
    const query: Record<string, string> = { page: target.path }
    if (target.anchor) query['h'] = target.anchor
    if (target.find)
      Object.assign(query, { find: target.find.text, n: `${target.find.occurrence}` })
    void router.push({
      name: 'devdocs',
      params: { section: target.section ?? section.value },
      query
    })
  }

  const switchSection = (s: DocsSection) =>
    void router.push({ name: 'devdocs', params: { section: s } })

  const switchSource = (next: DocsSource): void => {
    if (next === source.value) return
    switchSection(SOURCE_PAIR[section.value])
  }

  /** 在结果页上再次搜索时替换当前记录，关闭结果后能直接回到搜索前的页面。 */
  function searchText(keyword: string): void {
    const to = { name: 'devdocs', params: { section: section.value }, query: { q: keyword } }
    void (textQuery.value && !pageQuery.value ? router.replace(to) : router.push(to))
  }

  const closeSearch = (): void => {
    const state = window.history.state as { back?: unknown } | null
    if (state?.back) router.back()
    else switchSection(section.value)
  }
  return {
    section,
    source,
    pageQuery,
    anchor,
    textQuery,
    findTarget,
    open,
    switchSection,
    switchSource,
    searchText,
    closeSearch
  }
}

export function useDocs() {
  const { t } = useI18n()
  const { failureText } = useRequest()
  const { pageQuery, ...nav } = useDocsRoute()
  const { section } = nav
  const catalog = shallowRef<DocCatalogView | null>(null)
  const page = shallowRef<DocPageView | null>(null)
  const catalogError = ref<string | null>(null)
  const pageError = ref<string | null>(null)
  const loading = ref(false)
  const pageLoading = ref(false)

  // 没有指定页面时不打开任何一篇，显示引导
  const currentPath = computed(() =>
    catalog.value ? matchPage(catalog.value.pages, pageQuery.value) : null
  )
  const rendered = computed(() => (page.value ? renderDoc(page.value.markdown) : null))

  async function loadCatalog(target: DocsSection): Promise<void> {
    loading.value = true
    catalogError.value = null
    const result = await devdocsApi.catalog(target)
    if (target !== section.value) return
    loading.value = false
    if (isOk(result)) catalog.value = result.value
    else catalogError.value = failureText(result) ?? t('errors.unknown')
  }

  async function loadPage(target: DocsSection, path: string): Promise<void> {
    pageLoading.value = true
    pageError.value = null
    const result = await devdocsApi.page(target, path)
    if (path !== currentPath.value) return
    pageLoading.value = false
    if (isOk(result)) page.value = result.value
    else pageError.value = failureText(result) ?? t('errors.unknown')
  }

  watch(section, (s) => void loadCatalog(s), { immediate: true })
  watch([catalog, currentPath], ([c, path]) => {
    if (c && path && c.section === section.value && page.value?.path !== path) {
      void loadPage(c.section, path)
    }
  })

  const retry = () =>
    void (catalog.value && currentPath.value
      ? loadPage(section.value, currentPath.value)
      : loadCatalog(section.value))

  return {
    ...nav,
    catalog,
    page,
    rendered,
    currentPath,
    loading,
    pageLoading,
    catalogError,
    pageError,
    retry
  }
}
