/** 编辑器独立草稿提案操作：预览（画布 live vs 草稿 draft 对比图与节点树）、原子应用与丢弃。 */
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  EditorDraftPreviewResult,
  EditorDraftPreviewSide,
  EditorSceneChangedEvent,
  JsonUiSceneView
} from '../../../../shared/dto/studio-editor'
import { encodeSceneRgbaToPngAsync } from '../assets'
import type { EditorSession } from './sessions.registry'
import {
  broadcastAllWindows,
  renderSessionView,
  type EditorRuntimeContext,
  type RenderQuery
} from './sessions.state'

export function emitSceneChanged(ctx: EditorRuntimeContext, event: EditorSceneChangedEvent): void {
  const win = ctx.windows.windowOfTab(event.tabId)
  if (!win) return
  ctx.deps.windows.send(win.windowId, 'studio-editor:scene-changed', event)
}

async function toPreviewSide(scene: JsonUiSceneView): Promise<EditorDraftPreviewSide> {
  const png = await encodeSceneRgbaToPngAsync(scene.rgba, {
    width: scene.width,
    height: scene.height,
    scale: scene.scale
  })
  return {
    dataUrl: `data:image/png;base64,${png.toString('base64')}`,
    width: scene.width,
    height: scene.height,
    scale: scene.scale,
    ref: scene.ref,
    tree: scene.tree
  }
}

export async function draftPreviewOp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  query: RenderQuery
): Promise<Result<EditorDraftPreviewResult>> {
  const draft = session.draft
  if (!draft) {
    return ok({
      tabId: session.tabId,
      hasDraft: false,
      draftId: null,
      draftLabel: null,
      createdAt: null,
      baseChanged: false,
      live: null,
      draft: null
    })
  }
  const baseChanged = draft.baseText !== session.currentText
  const [liveRes, draftRes] = await Promise.all([
    renderSessionView(ctx, session, { ...query, target: 'live', includeHeadlessLabels: true }),
    renderSessionView(ctx, session, { ...query, target: 'draft', includeHeadlessLabels: true })
  ])
  if (!isOk(liveRes)) return liveRes
  if (!isOk(draftRes)) return draftRes
  const [live, draftSide] = await Promise.all([
    toPreviewSide(liveRes.value),
    toPreviewSide(draftRes.value)
  ])
  return ok({
    tabId: session.tabId,
    hasDraft: true,
    draftId: draft.id,
    draftLabel: draft.label,
    createdAt: draft.createdAt,
    baseChanged,
    live,
    draft: draftSide
  })
}

export async function applyDraftOp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  input: RenderQuery & { readonly notifyRenderer?: boolean }
): Promise<Result<JsonUiSceneView>> {
  const applied = ctx.sessions.applyDraft(session.tabId)
  if (!applied) {
    return fail('invalid', '当前会话没有待应用的草稿提案', { code: 'editor_draft_not_found' })
  }
  const rendered = await renderSessionView(ctx, session, { ...input, target: 'live' })
  if (!isOk(rendered)) return rendered
  if (input.notifyRenderer !== false) {
    emitSceneChanged(ctx, {
      tabId: session.tabId,
      selectedPath: session.selectedPath,
      highlightPaths: session.selectedPath ? [session.selectedPath] : [],
      reason: 'draft_applied'
    })
  }
  void broadcastAllWindows(ctx)
  return rendered
}

export async function discardDraftOp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  notifyRenderer = true
): Promise<Result<{ readonly tabId: string; readonly discarded: boolean }>> {
  const discarded = ctx.sessions.discardDraft(session.tabId)
  if (discarded && notifyRenderer) {
    emitSceneChanged(ctx, {
      tabId: session.tabId,
      selectedPath: session.selectedPath,
      highlightPaths: [],
      reason: 'draft_discarded'
    })
  }
  if (discarded) void broadcastAllWindows(ctx)
  return ok({ tabId: session.tabId, discarded })
}
