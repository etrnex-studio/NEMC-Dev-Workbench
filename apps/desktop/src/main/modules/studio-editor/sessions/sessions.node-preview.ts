/** 独立节点子树渲染预览：按目标节点路径强制可见并跳过 2x 光栅，快速输出局部 DrawList 与真实包围盒。 */
import { fail, ok, type Result } from '@workbench/shared'
import type {
  JsonUiNodePreviewView,
  JsonUiSceneDrawOp,
  JsonUiSceneLabel,
  JsonUiSceneNode
} from '../../../../shared/dto/studio-editor'
import type { EditorSession } from './sessions.registry'
import {
  collectDirtyDocs,
  getCachedDevPackPath,
  getCachedProjectAssets,
  type EditorRuntimeContext,
  type RenderQuery
} from './sessions.state'

function drawOpRect(
  op: JsonUiSceneDrawOp,
  labels: readonly JsonUiSceneLabel[]
): readonly [number, number, number, number] | null {
  if (op.kind === 'label') {
    const l = labels[op.labelIndex]
    return l ? [l.x, l.y, Math.max(l.w, 1), Math.max(l.h, 10)] : null
  }
  if (op.clip) {
    const x0 = Math.max(op.dst[0], op.clip[0])
    const y0 = Math.max(op.dst[1], op.clip[1])
    const x1 = Math.min(op.dst[0] + op.dst[2], op.clip[2])
    const y1 = Math.min(op.dst[1] + op.dst[3], op.clip[3])
    return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null
  }
  return op.dst[2] > 0 && op.dst[3] > 0 ? op.dst : null
}

export function computeVisualBounds(
  nodes: readonly JsonUiSceneNode[],
  drawOps: readonly JsonUiSceneDrawOp[],
  labels: readonly JsonUiSceneLabel[]
): readonly [number, number, number, number] | null {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  const include = (r: readonly [number, number, number, number] | null): void => {
    if (!r || r[2] <= 0 || r[3] <= 0) return
    if (r[0] < x0) x0 = r[0]
    if (r[1] < y0) y0 = r[1]
    if (r[0] + r[2] > x1) x1 = r[0] + r[2]
    if (r[1] + r[3] > y1) y1 = r[1] + r[3]
  }
  for (const op of drawOps) include(drawOpRect(op, labels))
  if (x1 > x0 && y1 > y0) return [x0, y0, x1 - x0, y1 - y0]
  for (const n of nodes) include(n.rect)
  return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null
}

function resolveSourceText(session: EditorSession, target?: RenderQuery['target']): string {
  return target === 'draft' && session.draft !== null ? session.draft.text : session.currentText
}

function buildPreviewView(
  nodePath: string,
  rendered: {
    readonly ref: string
    readonly width: number
    readonly height: number
    readonly nodes: readonly JsonUiSceneNode[]
    readonly labels: readonly JsonUiSceneLabel[]
    readonly drawOps?: readonly JsonUiSceneDrawOp[]
  }
): JsonUiNodePreviewView {
  const drawOps = rendered.drawOps ?? []
  const sceneNode = rendered.nodes.find((n) => n.path === nodePath) ?? rendered.nodes[0] ?? null
  return {
    nodePath,
    ref: rendered.ref,
    width: rendered.width,
    height: rendered.height,
    bounds: computeVisualBounds(rendered.nodes, drawOps, rendered.labels),
    sceneNode,
    labels: rendered.labels,
    drawOps
  }
}

function resolveViewport(
  session: EditorSession,
  query: RenderQuery
): { readonly width: number; readonly height: number } {
  return {
    width: query.width ?? session.lastViewport?.width ?? 640,
    height: query.height ?? session.lastViewport?.height ?? 360
  }
}

export async function previewNodeOp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  query: RenderQuery & { readonly nodePath: string }
): Promise<Result<JsonUiNodePreviewView>> {
  try {
    const [devPackPath, cachedAssets] = await Promise.all([
      getCachedDevPackPath(ctx),
      getCachedProjectAssets(ctx, session.projectId)
    ])
    const dirtyDocs = collectDirtyDocs(ctx, session)
    const { width, height } = resolveViewport(session, query)
    const rendered = await ctx.deps.worker.renderScene({
      sourceText: resolveSourceText(session, query.target),
      filePath: session.filePath,
      packRoot: session.packRoot,
      projectPackRoots: cachedAssets?.projectPackRoots ?? [],
      devPackPath,
      ref: query.ref,
      width,
      height,
      preset: query.preset ?? 'desktop',
      safezoneInsets: query.safezoneInsets,
      scenario: query.scenario,
      isolateNodePath: query.nodePath,
      skipRaster: true,
      ...(dirtyDocs.length > 0 ? { dirtyDocs } : {})
    })
    return ok(buildPreviewView(query.nodePath, rendered))
  } catch (error) {
    return fail('invalid', error instanceof Error ? error.message : String(error), {
      code: 'editor_render_failed'
    })
  }
}
