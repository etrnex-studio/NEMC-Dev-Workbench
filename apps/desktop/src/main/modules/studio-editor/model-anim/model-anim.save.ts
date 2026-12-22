/** 模型与动作校验落盘、宿主挂载/Sidecar 写盘与 confirmSave 原子提交用例。 */
import {
  validateRigSidecarDocument,
  type RigSidecarDocument
} from '@workbench/mc-model-anim-engine'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  AnimValidateSaveInput,
  AnimValidateSaveResult
} from '../../../../shared/dto/studio-editor'
import { writeAtomically } from '../../../infra/json-store'
import { resolveSessionSourceKey, saveRigMetaOp } from '../rig-meta'
import {
  broadcastAllWindows,
  emitSceneChanged,
  isVirtualBuiltinPath,
  normalizeBedrockAnimTextForDisk,
  saveAnimationFileOp,
  type EditorRuntimeContext,
  type EditorSession,
  type ModelAnimHostSaveHooks
} from '../sessions'
import { isAnimFilePath, type ResolvedModelAnimContext } from './model-anim.context'
import { animDraftApplyOp } from './model-anim.draft'
import { buildValidationIssues } from './model-anim.scene'
import {
  animValidateOp,
  buildValidationContextReport,
  reportExtraFields,
  type ValidationBundle
} from './model-anim.validate'
import { guardBuiltinGeometrySave } from './model-anim.virtual'

export { animValidateOp, buildValidationIssues }

async function writePrimaryAnimationOrHost(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  isMountedAnim: boolean
): Promise<Result<void>> {
  if (isMountedAnim && session.mountedAnim) {
    const savedAnim = await saveAnimationFileOp(ctx, {
      projectId: session.projectId,
      filePath: session.mountedAnim.filePath,
      text: session.mountedAnim.currentText,
      hostTabId: session.tabId
    })
    return isOk(savedAnim) ? ok(undefined) : savedAnim
  }
  const textToWrite = isAnimFilePath(session.filePath)
    ? normalizeBedrockAnimTextForDisk(session.currentText)
    : session.currentText
  ctx.deps.watcher.markSelfWrite(session.filePath)
  await writeAtomically(session.filePath, textToWrite)
  ctx.sessions.markSaved(session.tabId, textToWrite)
  return ok(undefined)
}

function resolveCanonicalSidecar(session: EditorSession, fallback: RigSidecarDocument) {
  if (!session.sidecarCurrentText) return fallback
  try {
    const parsed = validateRigSidecarDocument(JSON.parse(session.sidecarCurrentText))
    if (parsed.valid) return parsed.value
  } catch {
    // 损坏的缓存侧车文本回退为解析上下文中的未展开侧车快照
  }
  return fallback
}

async function persistSidecarOnSave(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  v: ResolvedModelAnimContext
): Promise<Result<void>> {
  if (!session.sidecarCurrentText) return ok(undefined)
  const savedSide = await saveRigMetaOp(ctx, {
    projectId: session.projectId,
    sourceKey: v.sourceKey,
    sidecar: resolveCanonicalSidecar(session, v.rawSidecar)
  })
  if (!isOk(savedSide)) return savedSide
  if (savedSide.value.saved) session.sidecarSavedText = session.sidecarCurrentText
  return ok(undefined)
}

async function commitValidatedSave(
  ctx: EditorRuntimeContext,
  opts: {
    readonly session: EditorSession
    readonly v: ResolvedModelAnimContext
    readonly includeDraft: boolean
    readonly overwrite: boolean
  }
): Promise<Result<void>> {
  const { session, v, includeDraft, overwrite } = opts
  const isMountedAnim = v.targetSource === 'mounted_anim' && Boolean(session.mountedAnim)
  if (!isMountedAnim) {
    const roGuard = guardBuiltinGeometrySave(session)
    if (!isOk(roGuard)) return roGuard
  }
  if (v.hasDraft && includeDraft) {
    const applied = await animDraftApplyOp(ctx, session, {
      tabId: session.tabId,
      overwrite,
      notifyRenderer: true
    })
    if (!isOk(applied)) return applied
  }
  if (
    v.targetSource !== 'sidecar_only' &&
    (isMountedAnim || !isVirtualBuiltinPath(session.filePath))
  ) {
    const writeRes = await writePrimaryAnimationOrHost(ctx, session, isMountedAnim)
    if (!isOk(writeRes)) return writeRes
  }
  return persistSidecarOnSave(ctx, session, v)
}

async function performSaveAndBroadcast(
  ctx: EditorRuntimeContext,
  opts: {
    readonly session: EditorSession
    readonly v: ResolvedModelAnimContext
    readonly input: AnimValidateSaveInput
    readonly filesToWrite: string[]
    readonly report: ValidationBundle
  }
): Promise<Result<AnimValidateSaveResult>> {
  const saved = await commitValidatedSave(ctx, {
    session: opts.session,
    v: opts.v,
    includeDraft: Boolean(opts.input.includeDraft),
    overwrite: Boolean(opts.input.overwrite)
  })
  if (!isOk(saved)) return saved
  emitSceneChanged(ctx, {
    tabId: opts.session.tabId,
    selectedPath: opts.session.selectedPath,
    highlightPaths: [],
    reason: 'reload',
    scope: 'scene',
    hasDraft: false
  })
  await broadcastAllWindows(ctx)
  return ok({
    tabId: opts.session.tabId,
    validated: true,
    readyToSave: true,
    saved: true,
    pendingDraft: false,
    filesToWrite: opts.filesToWrite,
    mcdkReloadTriggered: false,
    ...reportExtraFields(opts.report),
    pendingDraftDiff: null,
    unsavedDiskDiff: null
  })
}

/** 执行 Bedrock/Java 兼容性校验；仅当 confirmSave=true 且无阻塞错误时原子写盘。 */
export async function animValidateSaveOp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  input: AnimValidateSaveInput
): Promise<Result<AnimValidateSaveResult>> {
  const includeDraft = Boolean(input.includeDraft)
  const res = await buildValidationContextReport(ctx, session, {
    target: includeDraft ? 'auto' : 'live',
    targetPlatform: input.targetPlatform ?? 'bedrock',
    includeDraft
  })
  if (!isOk(res)) return res
  const { v, report, filesToWrite } = res.value
  if (input.confirmSave && v.hasDraft && !includeDraft) {
    return fail('invalid', '存在未应用的草稿提案，请先应用或传 includeDraft=true 再保存', {
      code: 'studio_anim_pending_draft_unapplied'
    })
  }
  if (!input.confirmSave) {
    return ok({
      tabId: session.tabId,
      validated: true,
      readyToSave: !report.hasErrors,
      saved: false,
      pendingDraft: v.hasDraft,
      filesToWrite,
      mcdkReloadTriggered: false,
      ...reportExtraFields(report)
    })
  }
  if (report.isReadonlyTarget) return guardBuiltinGeometrySave(session)
  if (report.hasErrors) {
    return fail(
      'invalid',
      report.issues.find((i) => i.severity === 'error')?.message ?? '校验失败',
      {
        code: 'studio_anim_validation_failed'
      }
    )
  }
  return performSaveAndBroadcast(ctx, { session, v, input, filesToWrite, report })
}

async function saveMountedAnimIfDirty(ctx: EditorRuntimeContext, session: EditorSession) {
  const m = session.mountedAnim
  if (!m || m.currentText === m.savedText) return ok(false)
  const res = await saveAnimationFileOp(ctx, {
    projectId: session.projectId,
    filePath: m.filePath,
    text: m.currentText,
    hostTabId: session.tabId
  })
  return isOk(res) ? ok(true) : res
}

async function saveModelAnimSidecarIfDirty(ctx: EditorRuntimeContext, session: EditorSession) {
  if (
    session.kind !== 'model_anim' ||
    !session.sidecarCurrentText ||
    session.sidecarCurrentText === session.sidecarSavedText
  ) {
    return ok(false)
  }
  const parsed = validateRigSidecarDocument(JSON.parse(session.sidecarCurrentText))
  if (!parsed.valid) {
    return fail('invalid', parsed.errors[0] ?? '骨骼 Sidecar 校验失败', {
      code: 'invalid_rig_sidecar'
    })
  }
  const saved = await saveRigMetaOp(ctx, {
    projectId: session.projectId,
    sourceKey: resolveSessionSourceKey(session),
    sidecar: parsed.value
  })
  if (!isOk(saved)) return saved
  if (saved.value.saved) session.sidecarSavedText = session.sidecarCurrentText
  return ok(saved.value.saved)
}

export const modelAnimHostSaveHooks: ModelAnimHostSaveHooks = {
  guardBuiltin: guardBuiltinGeometrySave,
  async saveMountedAndSidecar(ctx, session) {
    const mRes = await saveMountedAnimIfDirty(ctx, session)
    if (!isOk(mRes)) return mRes
    try {
      const sRes = await saveModelAnimSidecarIfDirty(ctx, session)
      return isOk(sRes) ? ok({ mountedDirty: mRes.value, sidecarSaved: sRes.value }) : sRes
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return fail('invalid', `骨骼 Sidecar JSON 解析失败：${msg}`, { code: 'invalid_rig_sidecar' })
    }
  }
}
