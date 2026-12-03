/** 画布命中检测与锚点坐标辅助：过滤不可见节点，已聚焦控件拥有最高交互优先级，支持双击穿透。 */
import type { JsonUiAnchor, JsonUiSceneNode } from '../../../../../../../shared/dto/studio-editor'

export interface DragDelta {
  readonly dx: number
  readonly dy: number
  readonly dw: number
  readonly dh: number
}

const ANCHOR_MAP: Readonly<Record<JsonUiAnchor, readonly [number, number]>> = {
  top_left: [0, 0],
  top_middle: [0.5, 0],
  top_right: [1, 0],
  left_middle: [0, 0.5],
  center: [0.5, 0.5],
  right_middle: [1, 0.5],
  bottom_left: [0, 1],
  bottom_middle: [0.5, 1],
  bottom_right: [1, 1]
}

export function previewNodeRect(
  node: JsonUiSceneNode,
  dp: DragDelta | null
): readonly [number, number, number, number] {
  return [
    node.rect[0] + (dp?.dx ?? 0),
    node.rect[1] + (dp?.dy ?? 0),
    Math.max(4, node.rect[2] + (dp?.dw ?? 0)),
    Math.max(4, node.rect[3] + (dp?.dh ?? 0))
  ]
}

export function computeAnchorLine(opts: {
  readonly sel: JsonUiSceneNode
  readonly parent: JsonUiSceneNode
  readonly dp: DragDelta | null
  readonly zoom: number
}): { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number } {
  const { sel, parent, dp, zoom } = opts
  const [afX, afY] = ANCHOR_MAP[sel.anchorFrom]
  const [atX, atY] = ANCHOR_MAP[sel.anchorTo]
  const [sx, sy, sw, sh] = previewNodeRect(sel, dp)
  return {
    x1: (parent.rect[0] + parent.rect[2] * afX) * zoom,
    y1: (parent.rect[1] + parent.rect[3] * afY) * zoom,
    x2: (sx + sw * atX) * zoom,
    y2: (sy + sh * atY) * zoom
  }
}

export function computeFitZoom(
  stage: readonly [number, number],
  scene: readonly [number, number]
): number {
  if (scene[0] <= 0 || scene[1] <= 0) return 1
  const availW = Math.max(120, stage[0] - 64)
  const availH = Math.max(100, stage[1] - 96)
  const raw = Math.min(availW / scene[0], availH / scene[1])
  return Math.max(0.25, Math.min(12, Number(raw.toFixed(3))))
}

function collectHits(nodes: readonly JsonUiSceneNode[], lx: number, ly: number): JsonUiSceneNode[] {
  const hits = nodes.filter(
    (n) =>
      n.visible &&
      n.rect[2] > 0 &&
      n.rect[3] > 0 &&
      lx >= n.rect[0] &&
      lx <= n.rect[0] + n.rect[2] &&
      ly >= n.rect[1] &&
      ly <= n.rect[1] + n.rect[3]
  )
  hits.sort((a, b) => {
    if (b.layer !== a.layer) return b.layer - a.layer
    const visA = a.type === 'panel' ? 0 : 1
    const visB = b.type === 'panel' ? 0 : 1
    if (visB !== visA) return visB - visA
    const areaA = a.rect[2] * a.rect[3]
    const areaB = b.rect[2] * b.rect[3]
    if (areaA !== areaB) return areaA - areaB
    return b.path.length - a.path.length
  })
  return hits
}

export interface HitTestOptions {
  readonly focusedPath?: string | null
  readonly editablePaths?: ReadonlySet<string>
}

function findEditableCompositeAncestor(
  node: JsonUiSceneNode,
  hits: readonly JsonUiSceneNode[],
  editablePaths: ReadonlySet<string>
): JsonUiSceneNode | null {
  const hitByPath = new Map(hits.map((h) => [h.path, h]))
  let cur: string | null = node.parentPath
  while (cur) {
    const candidate = hitByPath.get(cur)
    if (candidate && candidate.parentPath !== null && editablePaths.has(candidate.path)) {
      return candidate
    }
    cur = candidate?.parentPath ?? (cur.includes('/') ? cur.slice(0, cur.lastIndexOf('/')) : null)
  }
  return null
}

export function hitTestSceneNode(
  nodes: readonly JsonUiSceneNode[],
  point: readonly [number, number],
  focusOrOpts?: string | null | HitTestOptions
): JsonUiSceneNode | null {
  const hits = collectHits(nodes, point[0], point[1])
  if (hits.length === 0) return null
  const opts: HitTestOptions =
    typeof focusOrOpts === 'string' || focusOrOpts == null
      ? { focusedPath: focusOrOpts }
      : focusOrOpts
  if (opts.focusedPath) {
    const focused = hits.find((n) => n.path === opts.focusedPath)
    if (focused && focused.type !== 'screen' && focused.parentPath !== null) return focused
  }
  const top = hits[0]
  if (!top) return null
  if (opts.editablePaths && !opts.editablePaths.has(top.path)) {
    const promoted = findEditableCompositeAncestor(top, hits, opts.editablePaths)
    if (promoted) return promoted
  }
  return top
}

/** 双击穿透：在同一坐标处按重叠顺序切换到下一个控件。 */
export function hitTestNextUnderCursor(
  nodes: readonly JsonUiSceneNode[],
  point: readonly [number, number],
  currentPath: string | null
): JsonUiSceneNode | null {
  const hits = collectHits(nodes, point[0], point[1])
  if (hits.length === 0) return null
  if (!currentPath) return hits[0] ?? null
  const idx = hits.findIndex((n) => n.path === currentPath)
  if (idx < 0) return hits[0] ?? null
  return hits[(idx + 1) % hits.length] ?? null
}
