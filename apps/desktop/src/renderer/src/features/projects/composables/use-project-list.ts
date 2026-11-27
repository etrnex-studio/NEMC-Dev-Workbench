import { computed, reactive, watch, type Ref } from 'vue'
import type { ProjectCard } from '../../../../../shared/dto/projects'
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
  inspector: { open: true, tab: 'detail' }
})

/** 读取上次的状态；存储不可用或内容不合法时用默认值。 */
function restore(): ListState {
  const state = defaults()
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<ListState>
    if (PROJECT_FILTERS.includes(saved.filter as ProjectFilter)) state.filter = saved.filter!
    if (GROUPINGS.includes(saved.grouping as ProjectGrouping)) state.grouping = saved.grouping!
    if (VIEWS.includes(saved.view as ProjectView)) state.view = saved.view!
    if (typeof saved.highlight === 'boolean') state.highlight = saved.highlight
    if (saved.collapsed && typeof saved.collapsed === 'object') state.collapsed = saved.collapsed
    if (typeof saved.selected === 'string') state.selected = saved.selected
    if (typeof saved.inspector?.open === 'boolean') state.inspector.open = saved.inspector.open
  } catch {
    // 存储不可用时使用默认值
  }
  return state
}

function persist(state: ListState): void {
  try {
    const { keyword: _keyword, ...rest } = state
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(rest))
  } catch {
    // 存储不可用时不保存
  }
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
