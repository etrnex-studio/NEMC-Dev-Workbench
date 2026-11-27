/**
 * 项目之间的前置关系：以 .mcwb 中记录的项目 ID 为准（在工作台中添加），manifest 依赖按 header.uuid
 * 匹配到的作为补充；记录了但本机没有登记的前置列为缺失。
 */
import { compareVersions } from '@workbench/shared'
import type { WorkbenchRelation } from '@workbench/workspace-core'
import type {
  MissingRelationView,
  ProjectPackView,
  ProjectPrerequisiteView,
  ProjectRelationView
} from '../../../../shared/dto/projects'

export interface GraphNode {
  readonly id: string
  readonly name: string
  readonly packs: readonly ProjectPackView[]
  readonly relations: readonly WorkbenchRelation[]
}

/** a 是否不低于 b（按点分数字比较）。 */
const atLeast = (a: string, b: string): boolean => compareVersions(a, b) >= 0

/** 按 manifest 识别：同一对项目只记一条；ok 表示被依赖的包满足要求的最低版本。 */
export function dependencyRelations(nodes: readonly GraphNode[]): ProjectRelationView[] {
  const owners = new Map<string, { id: string; version: string }>()
  for (const n of nodes) {
    for (const pack of n.packs)
      if (pack.uuid) owners.set(pack.uuid, { id: n.id, version: pack.version })
  }
  const seen = new Set<string>()
  const relations: ProjectRelationView[] = []
  for (const n of nodes) {
    for (const dep of n.packs.flatMap((pack) => pack.dependencies)) {
      const target = owners.get(dep.uuid)
      const key = `${n.id}>${target?.id}`
      if (!target || target.id === n.id || seen.has(key)) continue
      seen.add(key)
      relations.push({
        from: n.id,
        to: target.id,
        type: 'depends',
        source: 'manifest',
        constraint: dep.version,
        ok: atLeast(target.version, dep.version)
      })
    }
  }
  return relations
}

const sameId = (a: string, b: string): boolean => a.toUpperCase() === b.toUpperCase()

/** 全部关系与缺失的前置：.mcwb 中的记录优先，同一对项目的 manifest 识别结果并入其版本要求。 */
export function projectRelations(nodes: readonly GraphNode[]): {
  relations: ProjectRelationView[]
  missing: MissingRelationView[]
} {
  const detected = dependencyRelations(nodes)
  const relations: ProjectRelationView[] = []
  const missing: MissingRelationView[] = []
  for (const n of nodes) {
    for (const r of n.relations) {
      const target = nodes.find((other) => sameId(other.id, r.project))
      if (!target) {
        missing.push({ from: n.id, project: r.project, name: r.name, repo: r.repo ?? null })
        continue
      }
      const manifest = detected.find((d) => d.from === n.id && d.to === target.id)
      relations.push({
        from: n.id,
        to: target.id,
        type: 'depends',
        source: 'workbench',
        constraint: manifest?.constraint ?? '',
        ok: manifest?.ok ?? true
      })
    }
  }
  const recorded = (d: ProjectRelationView) =>
    relations.some((r) => r.from === d.from && r.to === d.to)
  return { relations: [...relations, ...detected.filter((d) => !recorded(d))], missing }
}

/** 一个项目的直接前置：已登记的与缺失的。 */
export function prerequisitesOf(
  id: string,
  nodes: readonly GraphNode[],
  graph: ReturnType<typeof projectRelations>
): ProjectPrerequisiteView[] {
  const nameOf = (other: string) => nodes.find((n) => n.id === other)?.name ?? other
  const present = graph.relations
    .filter((r) => r.from === id && r.type === 'depends')
    .map((r) => ({
      project: r.to,
      name: nameOf(r.to),
      repo:
        nodes.find((n) => n.id === id)?.relations.find((x) => sameId(x.project, r.to))?.repo ??
        null,
      present: true,
      source: r.source
    }))
  const absent = graph.missing
    .filter((m) => m.from === id)
    .map((m) => ({
      project: m.project,
      name: m.name,
      repo: m.repo,
      present: false,
      source: 'workbench' as const
    }))
  return [...present, ...absent]
}

/** 开发测试时一起装载的前置：沿前置关系逐层展开，不含自己，按就近顺序。 */
export function prerequisiteClosure(
  id: string,
  relations: readonly ProjectRelationView[]
): string[] {
  const out: string[] = []
  const queue = [id]
  while (queue.length) {
    const current = queue.shift() ?? ''
    for (const r of relations) {
      if (r.from !== current || r.to === id || out.includes(r.to)) continue
      out.push(r.to)
      queue.push(r.to)
    }
  }
  return out
}

/** 把 target 设为 id 的前置会不会形成循环（target 已经直接或间接以 id 为前置）。 */
export const wouldCycle = (
  id: string,
  target: string,
  relations: readonly ProjectRelationView[]
): boolean => target === id || prerequisiteClosure(target, relations).includes(id)
