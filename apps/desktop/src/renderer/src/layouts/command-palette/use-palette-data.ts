/** 命令面板的异步数据加载：本地项目与 MCP 按需加载并缓存，文档目录并行加载，平台组件搜索带防抖与代次防错序。 */
import { onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import { isOk } from '@workbench/shared'
import {
  DOCS_NEW_SECTIONS,
  type DocCatalogView,
  type DocsSection
} from '../../../../shared/dto/devdocs'
import type { ListingRowView } from '../../../../shared/dto/listing'
import type { McpOverview } from '../../../../shared/dto/mcp'
import type { ProjectCard } from '../../../../shared/dto/projects'
import { useSessionStore } from '../../stores/session.store'
import { paletteApi } from './palette-api'
import type { PalettePrefix } from './palette-types'

const DOC_SECTIONS: readonly DocsSection[] = DOCS_NEW_SECTIONS
const REMOTE_DEBOUNCE_MS = 300

function useDevDocsCatalogs() {
  const docs = shallowRef<Partial<Record<DocsSection, DocCatalogView>>>({})
  const docsLoading = ref(false)
  let loaded = false

  async function ensure(): Promise<void> {
    if (loaded || docsLoading.value) return
    docsLoading.value = true
    try {
      const results = await Promise.all(DOC_SECTIONS.map((s) => paletteApi.devdocsCatalog(s)))
      const next: Partial<Record<DocsSection, DocCatalogView>> = { ...docs.value }
      results.forEach((result, i) => {
        const sec = DOC_SECTIONS[i]
        if (sec && isOk(result)) next[sec] = result.value
      })
      docs.value = next
      if (Object.keys(next).length === DOC_SECTIONS.length) loaded = true
    } finally {
      docsLoading.value = false
    }
  }

  function clear(): void {
    docs.value = {}
    loaded = false
  }

  return { docs, docsLoading, ensure, clear }
}

function useRemoteListingSearch(
  isOpen: Ref<boolean>,
  prefix: Ref<PalettePrefix>,
  text: Ref<string>
) {
  const session = useSessionStore()
  const remoteRows = shallowRef<readonly ListingRowView[]>([])
  const remoteLoading = ref(false)
  let timer: ReturnType<typeof setTimeout> | null = null
  let gen = 0

  function clear(): void {
    if (timer) clearTimeout(timer)
    timer = null
    gen += 1
    remoteLoading.value = false
    remoteRows.value = []
  }

  function schedule(keyword: string): void {
    if (timer) clearTimeout(timer)
    timer = null
    const current = ++gen
    if (!isOpen.value || prefix.value !== '' || !session.active || keyword.length < 2) {
      remoteLoading.value = false
      remoteRows.value = []
      return
    }
    remoteLoading.value = true
    timer = setTimeout(async () => {
      const result = await paletteApi.searchListing(keyword)
      if (current !== gen) return
      remoteLoading.value = false
      remoteRows.value = isOk(result) ? result.value.items : []
    }, REMOTE_DEBOUNCE_MS)
  }

  watch([isOpen, prefix, text, () => session.active?.id], () => schedule(text.value))
  watch(() => session.active?.id, clear)
  onBeforeUnmount(clear)

  return { remoteRows, remoteLoading, clear }
}

export function usePaletteData(
  isOpen: Ref<boolean>,
  prefix: Ref<PalettePrefix>,
  text: Ref<string>
) {
  const projects = shallowRef<readonly ProjectCard[]>([])
  const mcp = shallowRef<McpOverview | null>(null)
  const catalogs = useDevDocsCatalogs()
  const remote = useRemoteListingSearch(isOpen, prefix, text)
  let projectsLoaded = false

  async function ensureProjects(): Promise<void> {
    if (projectsLoaded) return
    const result = await paletteApi.projectsOverview()
    if (isOk(result)) {
      projects.value = result.value.projects
      projectsLoaded = true
    }
  }

  async function refreshMcp(): Promise<void> {
    const result = await paletteApi.mcpOverview()
    if (isOk(result)) mcp.value = result.value
  }

  watch(isOpen, (open) => {
    if (!open) {
      remote.clear()
      projects.value = []
      projectsLoaded = false
      catalogs.clear()
      return
    }
    void ensureProjects()
    void refreshMcp()
    if (prefix.value === '?') void catalogs.ensure()
  })

  watch(prefix, (mode) => {
    if (isOpen.value && mode === '?') void catalogs.ensure()
  })

  const unsubProjects = paletteApi.onProjectsChanged(() => {
    projectsLoaded = false
    if (isOpen.value) void ensureProjects()
  })
  const unsubMcp = paletteApi.onMcpChanged((overview) => {
    mcp.value = overview
  })
  onBeforeUnmount(() => {
    unsubProjects()
    unsubMcp()
  })

  return {
    projects,
    mcp,
    docs: catalogs.docs,
    docsLoading: catalogs.docsLoading,
    remoteRows: remote.remoteRows,
    remoteLoading: remote.remoteLoading
  }
}
