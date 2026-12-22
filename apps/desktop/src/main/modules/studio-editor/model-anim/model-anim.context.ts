/** 模型与动作 Agent 核心用例：会话上下文解析（并重导出离屏渲染用例）。 */
import {
  decodeBedrockAnimation,
  expandSingleSegmentBendRig,
  inferRigPhysicsMeta,
  normalizeRigMeta,
  validateRigSidecarDocument,
  type AnimationClip,
  type RigSidecarDocument,
  type SceneDocument
} from '@workbench/mc-model-anim-engine'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { RigSidecarSourceKey } from '../../../../shared/dto/studio-editor'
import { formatRigModelKey, loadRigMetaOp, resolveSessionSourceKey } from '../rig-meta'
import { normalizePathKey, type EditorRuntimeContext, type EditorSession } from '../sessions'
import { isAnimFilePath, resolveSessionSceneDoc } from './model-anim.scene'
import { ensureModelAnimRuntime, getSessionActiveClip } from './model-anim.virtual'

export { isAnimFilePath }

function resolveAnimTargetSource(session: EditorSession): Result<{
  readonly targetSource: 'session_text' | 'mounted_anim'
  readonly mountedFilePath: string | null
  readonly animText: string
}> {
  if (session.kind !== 'model_anim') {
    return fail('invalid', '当前编辑器会话类型不支持该操作', {
      code: 'editor_session_kind_mismatch'
    })
  }
  if (isAnimFilePath(session.filePath)) {
    return ok({
      targetSource: 'session_text',
      mountedFilePath: null,
      animText: session.currentText
    })
  }
  if (session.mountedAnim) {
    return ok({
      targetSource: 'mounted_anim',
      mountedFilePath: session.mountedAnim.filePath,
      animText: session.mountedAnim.currentText
    })
  }
  return fail('invalid', '当前模型会话尚未挂载动画文件，请先打开或挂载 .animation.json', {
    code: 'studio_anim_no_mounted_clip'
  })
}

function parseSidecarOrDefault(
  sidecarJson: string | null | undefined,
  doc: SceneDocument,
  sourceKey: RigSidecarSourceKey
): RigSidecarDocument {
  if (sidecarJson) {
    try {
      const parsed = validateRigSidecarDocument(JSON.parse(sidecarJson))
      if (parsed.valid) {
        return { ...parsed.value, rigMeta: normalizeRigMeta(doc, parsed.value.rigMeta).meta }
      }
    } catch {
      // 损坏的缓存侧车文本回退为重新推断默认骨骼配置
    }
  }
  return {
    version: 1,
    sourceKind: sourceKey.kind,
    modelKey: formatRigModelKey(sourceKey),
    rigMeta: inferRigPhysicsMeta(doc)
  }
}

export interface ResolvedModelAnimContext {
  readonly doc: SceneDocument
  readonly rawDoc: SceneDocument
  readonly sidecar: RigSidecarDocument
  readonly rawSidecar: RigSidecarDocument
  readonly sourceKey: RigSidecarSourceKey
  readonly targetSource: 'session_text' | 'mounted_anim' | 'sidecar_only' | null
  readonly mountedFilePath: string | null
  readonly liveAnimText: string | null
  readonly effectiveAnimText: string
  readonly clips: readonly AnimationClip[]
  readonly activeClip: AnimationClip | null
  readonly hasDraft: boolean
  readonly baseChanged: boolean
}

async function ensureCachedSidecar(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  sourceKey: RigSidecarSourceKey
) {
  if (session.sidecarCurrentText !== undefined) return
  const loadedSide = await loadRigMetaOp(ctx, { projectId: session.projectId, sourceKey })
  if (isOk(loadedSide) && loadedSide.value.found && loadedSide.value.sidecar) {
    const serialized = `${JSON.stringify(loadedSide.value.sidecar, null, 2)}\n`
    session.sidecarSavedText = serialized
    session.sidecarCurrentText = serialized
  }
}

function isMountedDraftMismatch(
  draft: NonNullable<ReturnType<typeof ensureModelAnimRuntime>['draft']>,
  mountedFilePath: string | null
): boolean {
  if (draft.targetSource !== 'mounted_anim') return false
  if (!draft.mountedFilePath || !mountedFilePath) return true
  return normalizePathKey(draft.mountedFilePath) !== normalizePathKey(mountedFilePath)
}

function readDraftTexts(
  session: EditorSession,
  opts: {
    readonly liveAnimText: string | null
    readonly mountedFilePath: string | null
    readonly target: 'live' | 'draft' | 'auto'
  }
) {
  const draft = ensureModelAnimRuntime(session).draft
  const live = opts.liveAnimText ?? ''
  if (!draft) {
    return {
      effectiveAnimText: live,
      sidecarRaw: session.sidecarCurrentText,
      hasDraft: false,
      baseChanged: false
    }
  }
  const mountedMismatch = isMountedDraftMismatch(draft, opts.mountedFilePath)
  const useDraft = opts.target !== 'live' && !mountedMismatch
  const effectiveAnimText = useDraft ? (draft.draftAnimText ?? live) : live
  const sidecarRaw =
    useDraft && draft.draftSidecarJson ? draft.draftSidecarJson : session.sidecarCurrentText
  const baseChanged =
    mountedMismatch ||
    draft.baseAnimText !== opts.liveAnimText ||
    (draft.baseSidecarJson ?? null) !== (session.sidecarCurrentText ?? null)
  return { effectiveAnimText, sidecarRaw, hasDraft: true, baseChanged }
}

function resolveClipSelection(
  clips: readonly AnimationClip[],
  session: EditorSession,
  opts: { readonly explicitName?: string; readonly requireClip: boolean }
) {
  const savedClip = getSessionActiveClip(session)
  const name =
    opts.explicitName ??
    (savedClip && clips.some((c) => c.name === savedClip) ? savedClip : undefined)
  if (!name) return ok(clips[0] ?? null)
  const hit = clips.find((c) => c.name === name) ?? null
  if (!hit && opts.requireClip) {
    return fail('invalid', `找不到动画剪辑：${name}`, { code: 'studio_anim_clip_not_found' })
  }
  return ok(hit)
}

function applyOptionalBendRig(
  rawDoc: SceneDocument,
  rawSidecar: RigSidecarDocument,
  expand: boolean
) {
  if (!expand || !rawSidecar.bendConfig?.enabled) return { doc: rawDoc, sidecar: rawSidecar }
  const expanded = expandSingleSegmentBendRig(rawDoc, rawSidecar.rigMeta, rawSidecar.bendConfig)
  return expanded.applied
    ? { doc: expanded.doc, sidecar: { ...rawSidecar, rigMeta: expanded.rigMeta } }
    : { doc: rawDoc, sidecar: rawSidecar }
}

export async function resolveModelAnimContext(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  opts?: {
    readonly target?: 'live' | 'draft' | 'auto'
    readonly clipName?: string
    readonly requireClip?: boolean
    readonly expandBend?: boolean
  }
): Promise<Result<ResolvedModelAnimContext>> {
  if (session.kind !== 'model_anim') {
    return fail('invalid', '当前编辑器会话类型不支持该操作', {
      code: 'editor_session_kind_mismatch'
    })
  }
  const srcRes = resolveAnimTargetSource(session)
  const requireClip = opts?.requireClip !== false
  if (!isOk(srcRes) && requireClip) return srcRes
  const src = isOk(srcRes)
    ? srcRes.value
    : { targetSource: 'sidecar_only' as const, mountedFilePath: null, animText: null }
  const sourceKey = resolveSessionSourceKey(session)
  await ensureCachedSidecar(ctx, session, sourceKey)
  const rawDoc = await resolveSessionSceneDoc(ctx, session)
  const texts = readDraftTexts(session, {
    liveAnimText: src.animText,
    mountedFilePath: src.mountedFilePath,
    target: opts?.target ?? 'auto'
  })
  const rawSidecar = parseSidecarOrDefault(texts.sidecarRaw, rawDoc, sourceKey)
  const { doc, sidecar } = applyOptionalBendRig(rawDoc, rawSidecar, opts?.expandBend !== false)
  const clips = texts.effectiveAnimText.trim()
    ? decodeBedrockAnimation(texts.effectiveAnimText).animations
    : []
  const clipRes = resolveClipSelection(clips, session, {
    explicitName: opts?.clipName,
    requireClip
  })
  if (!isOk(clipRes)) return clipRes
  return ok({
    doc,
    rawDoc,
    sidecar,
    rawSidecar,
    sourceKey,
    targetSource: src.targetSource,
    mountedFilePath: src.mountedFilePath,
    liveAnimText: src.animText,
    effectiveAnimText: texts.effectiveAnimText,
    clips,
    activeClip: clipRes.value,
    hasDraft: texts.hasDraft,
    baseChanged: texts.baseChanged
  })
}
