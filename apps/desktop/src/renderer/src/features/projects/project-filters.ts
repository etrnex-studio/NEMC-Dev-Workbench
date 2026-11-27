/** 项目页的搜索、筛选与分组；只依赖传入的数据，便于单独测试。 */
import type { ProjectCard, ProjectRelationView } from '../../../../shared/dto/projects'
import {
  canUpdate,
  isDone,
  isReviewing,
  isTodo,
  platformOf,
  type PlatformMap
} from './project-platform'

export type ProjectFilter =
  'all' | 'update' | 'review' | 'todo' | 'unbound' | 'related' | 'attention'
export type ProjectGrouping = 'time' | 'status' | 'series'
export type TimeBucket = 'today' | 'yesterday' | 'week' | 'month' | 'older'

export const PROJECT_FILTERS: readonly ProjectFilter[] = [
  'all',
  'update',
  'review',
  'todo',
  'unbound',
  'related',
  'attention'
]

/** 筛选与分组需要的上下文：平台状态与项目关系。 */
export interface ListContext {
  readonly platform: PlatformMap
  readonly relations: readonly ProjectRelationView[]
}

const relationCount = (id: string, relations: readonly ProjectRelationView[]): number =>
  relations.filter((r) => r.from === id || r.to === id).length

type Matcher = (p: ProjectCard, ctx: ListContext) => boolean

const MATCHERS: Readonly<Record<ProjectFilter, Matcher>> = {
  all: () => true,
  update: (p, ctx) => canUpdate(p, platformOf(p, ctx.platform)),
  review: (p, ctx) => isReviewing(platformOf(p, ctx.platform)),
  todo: (p, ctx) => isTodo(platformOf(p, ctx.platform)),
  unbound: (p) => p.health === 'ok' && p.bindingCount === 0,
  related: (p, ctx) => relationCount(p.id, ctx.relations) > 0,
  attention: (p) => p.health !== 'ok'
}

/** 名称、路径或平台组件 ID 包含关键字（不区分大小写，忽略空白）。 */
function matchesKeyword(project: ProjectCard, keyword: string): boolean {
  const k = keyword.replace(/\s/g, '').toLowerCase()
  if (!k) return true
  const hay = `${project.name} ${project.path} ${project.componentIds.join(' ')}`
  return hay.replace(/\s/g, '').toLowerCase().includes(k)
}

export function filterProjects(
  projects: readonly ProjectCard[],
  query: { keyword: string; filter: ProjectFilter; ctx: ListContext }
): ProjectCard[] {
  const match = MATCHERS[query.filter]
  return projects.filter((p) => match(p, query.ctx) && matchesKeyword(p, query.keyword))
}

export function filterCounts(
  projects: readonly ProjectCard[],
  ctx: ListContext
): Record<ProjectFilter, number> {
  const entries = PROJECT_FILTERS.map((f) => [
    f,
    projects.filter((p) => MATCHERS[f](p, ctx)).length
  ])
  return Object.fromEntries(entries) as Record<ProjectFilter, number>
}

/** 用于排序与分组的时间：目录修改时间，没有时取最近打开或登记时间。 */
export const projectTime = (p: ProjectCard): number => p.modifiedAt ?? p.openedAt ?? p.addedAt

const DAY = 24 * 60 * 60_000

export function timeBucket(ms: number, now: number): TimeBucket {
  const today = new Date(now).setHours(0, 0, 0, 0)
  const month = new Date(now)
  month.setDate(1)
  month.setHours(0, 0, 0, 0)
  if (ms >= today) return 'today'
  if (ms >= today - DAY) return 'yesterday'
  if (ms >= today - 6 * DAY) return 'week'
  if (ms >= month.getTime()) return 'month'
  return 'older'
}

export interface ProjectGroup {
  /** 分组键；时间与状态分组时也是文本键的后缀。 */
  readonly key: string
  readonly items: ProjectCard[]
  /** 系列分组的标题由项目名生成（第一个项目的名称与数量）。 */
  readonly lead?: string
}

const TIME_ORDER: readonly TimeBucket[] = ['today', 'yesterday', 'week', 'month', 'older']

function byTime(list: readonly ProjectCard[], now: number): ProjectGroup[] {
  return TIME_ORDER.map((key) => ({
    key,
    items: list.filter((p) => timeBucket(projectTime(p), now) === key)
  }))
}

/** 状态分组按顺序认领，每个项目只出现在第一个符合的组里。 */
function byStatus(list: readonly ProjectCard[], ctx: ListContext): ProjectGroup[] {
  const tests: [string, (p: ProjectCard) => boolean][] = [
    ['update', (p) => canUpdate(p, platformOf(p, ctx.platform))],
    ['review', (p) => isReviewing(platformOf(p, ctx.platform))],
    ['todo', (p) => isTodo(platformOf(p, ctx.platform))],
    ['done', (p) => isDone(platformOf(p, ctx.platform))],
    ['unbound', (p) => p.bindingCount === 0],
    ['other', () => true]
  ]
  const used = new Set<string>()
  return tests.map(([key, test]) => {
    const items = list.filter((p) => !used.has(p.id) && test(p))
    items.forEach((p) => used.add(p.id))
    return { key, items }
  })
}

function adjacency(
  list: readonly ProjectCard[],
  relations: readonly ProjectRelationView[]
): Map<string, Set<string>> {
  const adj = new Map(list.map((p) => [p.id, new Set<string>()]))
  for (const r of relations) {
    if (!adj.has(r.from) || !adj.has(r.to)) continue
    adj.get(r.from)?.add(r.to)
    adj.get(r.to)?.add(r.from)
  }
  return adj
}

/** 从 start 出发经关系能到达的全部项目（连通分量），并标记为已访问。 */
function component(start: string, adj: Map<string, Set<string>>, seen: Set<string>): Set<string> {
  const members = new Set<string>()
  const stack = [start]
  while (stack.length) {
    const cur = stack.pop() as string
    if (seen.has(cur)) continue
    seen.add(cur)
    members.add(cur)
    adj.get(cur)?.forEach((n) => stack.push(n))
  }
  return members
}

/** 系列：按关系连成的组，其余为独立项目。 */
function bySeries(list: readonly ProjectCard[], ctx: ListContext): ProjectGroup[] {
  const adj = adjacency(list, ctx.relations)
  const seen = new Set<string>()
  const groups: ProjectGroup[] = []
  for (const p of list) {
    if (seen.has(p.id) || !adj.get(p.id)?.size) continue
    const members = component(p.id, adj, seen)
    const items = list.filter((x) => members.has(x.id))
    groups.push({ key: `series-${p.id}`, items, lead: items[0]?.name ?? '' })
  }
  groups.push({ key: 'solo', items: list.filter((p) => !seen.has(p.id)) })
  return groups
}

/** 按分组方式归类；组内按时间新的在前，空组不返回。 */
export function groupProjects(
  projects: readonly ProjectCard[],
  input: { by: ProjectGrouping; ctx: ListContext; now: number }
): ProjectGroup[] {
  const sorted = [...projects].sort((a, b) => projectTime(b) - projectTime(a))
  const groups =
    input.by === 'time'
      ? byTime(sorted, input.now)
      : input.by === 'status'
        ? byStatus(sorted, input.ctx)
        : bySeries(sorted, input.ctx)
  return groups.filter((g) => g.items.length > 0)
}

/** 选中项目后与它直接相关的项目及关系类型（用于高亮）。 */
export function relatedMap(
  id: string | null,
  relations: readonly ProjectRelationView[]
): Map<string, ProjectRelationView['type']> {
  const map = new Map<string, ProjectRelationView['type']>()
  if (!id) return map
  for (const r of relations) {
    if (r.from === id) map.set(r.to, r.type)
    else if (r.to === id) map.set(r.from, r.type)
  }
  return map
}

/** 卡片与列表上的关系数：前置、被依赖与记录了但本机缺失的前置。 */
export interface RelationCounts {
  readonly depends: number
  readonly dependents: number
  readonly missing: number
}
