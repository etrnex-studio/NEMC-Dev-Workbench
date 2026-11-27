/** 关系图的分层布局：被依赖的项目在左，依赖它的项目逐层向右；没有关系的项目排在下方。 */
import type { ProjectRelationView } from '../../../../shared/dto/projects'

export const NODE_W = 176
export const NODE_H = 44
const COL_GAP = 72
const ROW_GAP = 20
const PAD = 16

interface GraphNode {
  readonly id: string
  readonly x: number
  readonly y: number
}

export interface GraphLayout {
  readonly nodes: readonly GraphNode[]
  readonly width: number
  readonly height: number
}

/** 层号 = 1 + 所依赖项目的最大层号；遇到环时按 0 处理。 */
function layers(
  ids: readonly string[],
  relations: readonly ProjectRelationView[]
): Map<string, number> {
  const deps = new Map(ids.map((id) => [id, [] as string[]]))
  for (const r of relations) if (deps.has(r.from) && deps.has(r.to)) deps.get(r.from)?.push(r.to)
  const memo = new Map<string, number>()
  const visit = (id: string, stack: Set<string>): number => {
    if (memo.has(id)) return memo.get(id) as number
    if (stack.has(id)) return 0
    stack.add(id)
    const below = (deps.get(id) ?? []).map((d) => visit(d, stack))
    stack.delete(id)
    const layer = below.length ? Math.max(...below) + 1 : 0
    memo.set(id, layer)
    return layer
  }
  ids.forEach((id) => visit(id, new Set()))
  return memo
}

export function layoutGraph(
  ids: readonly string[],
  relations: readonly ProjectRelationView[]
): GraphLayout {
  const linked = new Set(relations.flatMap((r) => [r.from, r.to]).filter((id) => ids.includes(id)))
  const related = ids.filter((id) => linked.has(id))
  const solo = ids.filter((id) => !linked.has(id))
  const layer = layers(related, relations)
  const rowsUsed = new Map<number, number>()
  const nodes: GraphNode[] = related.map((id) => {
    const col = layer.get(id) ?? 0
    const row = rowsUsed.get(col) ?? 0
    rowsUsed.set(col, row + 1)
    return { id, x: PAD + col * (NODE_W + COL_GAP), y: PAD + row * (NODE_H + ROW_GAP) }
  })
  const cols = Math.max(1, ...[...rowsUsed.keys()].map((c) => c + 1))
  const relatedHeight = Math.max(0, ...rowsUsed.values()) * (NODE_H + ROW_GAP)
  const perRow = Math.max(cols, 4)
  const top = PAD + relatedHeight + (related.length && solo.length ? ROW_GAP * 2 : 0)
  solo.forEach((id, i) => {
    nodes.push({
      id,
      x: PAD + (i % perRow) * (NODE_W + COL_GAP / 2),
      y: top + Math.floor(i / perRow) * (NODE_H + ROW_GAP)
    })
  })
  const width = Math.max(...nodes.map((n) => n.x + NODE_W), 0) + PAD
  const height = Math.max(...nodes.map((n) => n.y + NODE_H), 0) + PAD
  return { nodes, width, height }
}
