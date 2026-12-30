import { computed, reactive, watch, type Ref } from 'vue'
import type { ProjectCard } from '../../../../../shared/dto/projects'
import { readStorageJson, writeStorageJson } from '../../../lib/web-storage'
import type { InspectorTab } from '../components/inspector/ProjectInspector.vue'
import type { ProjectView } from '../components/list/ProjectsToolbar.vue'
import {
  filterCounts,
  filterProjects,
  groupProjects,
  PROJECT_FILTERS,
  type ListContext,
  type ProjectFilter,
  type ProjectGrouping
} from '../project-filters'

interface ListState {
  keyword: string
  filter: ProjectFilter
  grouping: ProjectGrouping
  view: ProjectView
  highlight: boolean
  collapsed: Record<string, boolean>
  selected: string | null
  inspector: { open: boolean; tab: InspectorTab }
}

const STORAGE_KEY = 'nw.projects.list'
const GROUPINGS: readonly ProjectGrouping[] = ['time', 'status', 'series']
const VIEWS: readonly ProjectView[] = ['grid', 'list', 'graph']

const defaults = (): ListState => ({
  keyword: '',
  filter: 'all',
  grouping: 'time',
  view: 'grid',
  highlight: true,
  collapsed: {},
  selected: null,
  inspector: { open: true, tab: 'saves' }
})

function restoreInspector(
  saved: Partial<ListState>['inspector'],
  hasSelected: boolean
): ListState['inspector'] {
  const open = typeof saved?.open === 'boolean' ? saved.open : true
  const tab: InspectorTab = hasSelected && saved?.tab === 'detail' ? 'detail' : 'saves'
  return { open, tab }
}

/** 读取上次的状态；存储不可用或内容不合法时用默认值。 */
function restore(): ListState {
  const state = defaults()
  const saved = readStorageJson<Partial<ListState>>(STORAGE_KEY, { area: 'session' })
  if (!saved) return state
  state.filter = PROJECT_FILTERS.find((x) => x === saved.filter) ?? state.filter
  state.grouping = GROUPINGS.find((x) => x === saved.grouping) ?? state.grouping
  state.view = VIEWS.find((x) => x === saved.view) ?? state.view
  if (typeof saved.highlight === 'boolean') state.highlight = saved.highlight
  if (saved.collapsed && typeof saved.collapsed === 'object') state.collapsed = saved.collapsed
  if (typeof saved.selected === 'string') state.selected = saved.selected
  state.inspector = restoreInspector(saved.inspector, state.selected !== null)
  return state
}

function persist(state: ListState): void {
  const { keyword: _keyword, ...rest } = state
  writeStorageJson(STORAGE_KEY, rest, { area: 'session' })
}

/** 项目页的搜索、筛选、分组、视图、选中与右侧面板；状态在本次运行期间保留。 */
export function useProjectList(projects: Ref<readonly ProjectCard[]>, ctx: Ref<ListContext>) {
  const state = reactive(restore())
  watch(state, () => persist(state), { deep: true })

  const counts = computed(() => filterCounts(projects.value, ctx.value))
  const filtered = computed(() =>
    filterProjects(projects.value, { keyword: state.keyword, filter: state.filter, ctx: ctx.value })
  )
  const groups = computed(() =>
    groupProjects(filtered.value, { by: state.grouping, ctx: ctx.value, now: Date.now() })
  )
  const selectedProject = computed(
    () => projects.value.find((p) => p.id === state.selected) ?? null
  )

  return {
    state,
    counts,
    filtered,
    groups,
    selectedProject,
    select(id: string) {
      state.selected = id
      state.inspector.tab = 'detail'
    },
    toggle: (key: string) => {
      const groupKey = `${state.grouping}:${key}`
      state.collapsed[groupKey] = !state.collapsed[groupKey]
    },
    isCollapsed: (key: string) => state.collapsed[`${state.grouping}:${key}`] === true
  }
}
