/** 火焰图（自上而下的冰柱图）的布局：宽度按总耗时分配，窄于 minPx 的节点及其子树不画。 */
import type { PerfNode } from '../../../../../shared/dto/logs'

export interface FlameRect {
  readonly x: number
  readonly w: number
  readonly depth: number
  readonly node: PerfNode
}

export function layoutFlame(roots: readonly PerfNode[], width: number, minPx = 1): FlameRect[] {
  const total = roots.reduce((n, r) => n + r.total, 0)
  if (total <= 0 || width <= 0) return []
  const scale = width / total
  const out: FlameRect[] = []
  const walk = (nodes: readonly PerfNode[], x: number, depth: number): void => {
    let at = x
    for (const node of nodes) {
      const w = node.total * scale
      if (w >= minPx) {
        out.push({ x: at, w, depth, node })
        walk(node.children, at, depth + 1)
      }
      at += w
    }
  }
  walk(roots, 0, 0)
  return out
}

/** 坐标处的节点；没有时为 null。 */
export function rectAt(
  rects: readonly FlameRect[],
  at: { x: number; y: number },
  rowHeight: number
): FlameRect | null {
  const depth = Math.floor(at.y / rowHeight)
  return rects.find((r) => r.depth === depth && at.x >= r.x && at.x < r.x + r.w) ?? null
}

/** 同名函数用同一种颜色：名称散列到暖色调里的一个色相。 */
export function hueOf(name: string): number {
  let hash = 0
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) | 0
  return 8 + (Math.abs(hash) % 42)
}
