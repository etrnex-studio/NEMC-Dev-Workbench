/** 模型与动作只读校验报告组装：缺失骨详情、Bezier 烘焙估算、待写入文件清单与草稿/磁盘差异。 */
import { stat } from 'node:fs/promises'
import { isOk, ok, type Result } from '@workbench/shared'
import type {
  AnimExportTargetPlatform,
  AnimValidateInput,
  AnimValidateResult,
  AnimValidationIssue,
  BedrockBakeEstimate,
  MissingRigBoneDetail,
  ModelAnimDraftSummary
} from '../../../../shared/dto/studio-editor'
import { resolveRigSidecarPath } from '../rig-meta'
import { isVirtualBuiltinPath, type EditorRuntimeContext, type EditorSession } from '../sessions'
import { resolveModelAnimContext, type ResolvedModelAnimContext } from './model-anim.context'
import { computeModelAnimDraftDiff } from './model-anim.diff'
import { buildDetailedValidationReport } from './model-anim.scene'
import { ensureModelAnimRuntime } from './model-anim.virtual'

export interface ValidationBundle {
  readonly isReadonlyTarget: boolean
  readonly issues: AnimValidationIssue[]
  readonly hasErrors: boolean
  readonly missingBonesByClip: Readonly<Record<string, readonly MissingRigBoneDetail[]>>
  readonly bedrockBakeEstimate: BedrockBakeEstimate | null
  readonly pendingDraftDiff: ModelAnimDraftSummary | null
  readonly unsavedDiskDiff: ModelAnimDraftSummary | null
}

async function resolveSidecarWritePath(
  ctx: EditorRuntimeContext,
  opts: {
    readonly session: EditorSession
    readonly v: ResolvedModelAnimContext
    readonly includeDraft: boolean
  }
): Promise<string | null> {
  const projRes = await ctx.deps.projectOf(opts.session.projectId)
  if (!isOk(projRes)) return null
  const sidePath = resolveRigSidecarPath(projRes.value.dir, opts.v.sourceKey)
  if (!isOk(sidePath)) return null
  const draftSide = opts.includeDraft
    ? ensureModelAnimRuntime(opts.session).draft?.draftSidecarJson
    : undefined
  const effSide = draftSide ?? opts.session.sidecarCurrentText
  if (effSide !== undefined && effSide !== opts.session.sidecarSavedText) {
    return sidePath.value.filePath
  }
  const existing = await stat(sidePath.value.filePath).catch(() => null)
  return existing ? sidePath.value.filePath : null
}

async function collectFilesToWrite(
  ctx: EditorRuntimeContext,
  opts: {
    readonly session: EditorSession
    readonly v: ResolvedModelAnimContext
    readonly includeDraft: boolean
  }
): Promise<string[]> {
  const { session, v } = opts
  const files: string[] = []
  if (v.targetSource === 'mounted_anim' && session.mountedAnim) {
    files.push(session.mountedAnim.filePath)
  } else if (v.targetSource === 'session_text' && !isVirtualBuiltinPath(session.filePath)) {
    files.push(session.filePath)
  }
  const sidecarFile = await resolveSidecarWritePath(ctx, opts)
  if (sidecarFile) files.push(sidecarFile)
  return files
}

function computePendingDraftDiff(
  session: EditorSession,
  v: ResolvedModelAnimContext
): ModelAnimDraftSummary | null {
  const draft = ensureModelAnimRuntime(session).draft
  if (!v.hasDraft || !draft) return null
  const liveSidecar = session.sidecarCurrentText ?? null
  return computeModelAnimDraftDiff({
    baseAnimText: v.liveAnimText,
    draftAnimText: draft.draftAnimText ?? v.liveAnimText,
    baseSidecarJson: liveSidecar,
    draftSidecarJson: draft.draftSidecarJson ?? liveSidecar
  }).summary
}

function resolveSavedAnimText(
  session: EditorSession,
  targetSource: ResolvedModelAnimContext['targetSource']
): string | null {
  if (targetSource === 'mounted_anim') return session.mountedAnim?.savedText ?? null
  return targetSource === 'session_text' ? session.savedText : null
}

function resolveEffectiveSidecarText(session: EditorSession, includeDraft: boolean): string | null {
  const draft = ensureModelAnimRuntime(session).draft
  if (includeDraft && draft?.draftSidecarJson != null) return draft.draftSidecarJson
  return session.sidecarCurrentText ?? null
}

function computeUnsavedDiskDiff(
  session: EditorSession,
  v: ResolvedModelAnimContext,
  includeDraft: boolean
): ModelAnimDraftSummary | null {
  const savedAnimText = resolveSavedAnimText(session, v.targetSource)
  const effectiveAnim = v.targetSource === 'sidecar_only' ? null : v.effectiveAnimText
  const savedSidecar = session.sidecarSavedText ?? null
  const effectiveSidecar = resolveEffectiveSidecarText(session, includeDraft)
  if (savedAnimText === effectiveAnim && savedSidecar === effectiveSidecar) return null
  return computeModelAnimDraftDiff({
    baseAnimText: savedAnimText,
    draftAnimText: effectiveAnim,
    baseSidecarJson: savedSidecar,
    draftSidecarJson: effectiveSidecar
  }).summary
}

function collectValidationReport(
  session: EditorSession,
  v: ResolvedModelAnimContext,
  opts: {
    readonly targetPlatform: AnimExportTargetPlatform
    readonly includeDraft: boolean
    readonly clipName?: string
  }
): ValidationBundle {
  const isReadonlyTarget =
    v.targetSource !== 'mounted_anim' && isVirtualBuiltinPath(session.filePath)
  const detailed = buildDetailedValidationReport({
    doc: v.doc,
    rawDoc: v.rawDoc,
    animText: v.effectiveAnimText,
    sidecar: v.sidecar,
    targetPlatform: opts.targetPlatform,
    clipName: opts.clipName
  })
  const issues = [...detailed.issues]
  if (isReadonlyTarget) {
    issues.push({
      severity: 'error',
      code: 'studio_anim_builtin_readonly',
      message: '内置人偶几何体为只读且未挂载外部动画文件，无法保存到磁盘'
    })
  }
  return {
    isReadonlyTarget,
    issues,
    hasErrors: issues.some((i) => i.severity === 'error'),
    missingBonesByClip: detailed.missingBonesByClip,
    bedrockBakeEstimate: detailed.bedrockBakeEstimate,
    pendingDraftDiff: computePendingDraftDiff(session, v),
    unsavedDiskDiff: computeUnsavedDiskDiff(session, v, opts.includeDraft)
  }
}

export function reportExtraFields(report: ValidationBundle) {
  return {
    issues: report.issues,
    missingBonesByClip: report.missingBonesByClip,
    bedrockBakeEstimate: report.bedrockBakeEstimate,
    pendingDraftDiff: report.pendingDraftDiff,
    unsavedDiskDiff: report.unsavedDiskDiff
  }
}

export async function buildValidationContextReport(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  opts: {
    readonly target: 'auto' | 'draft' | 'live'
    readonly targetPlatform: AnimExportTargetPlatform
    readonly includeDraft: boolean
    readonly clipName?: string
  }
) {
  const resolved = await resolveModelAnimContext(ctx, session, {
    target: opts.target,
    clipName: opts.clipName,
    requireClip: Boolean(opts.clipName)
  })
  if (!isOk(resolved)) return resolved
  const v = resolved.value
  const effectiveTarget: 'draft' | 'live' =
    opts.target === 'live' ? 'live' : v.hasDraft ? 'draft' : 'live'
  const incDraft = opts.includeDraft || effectiveTarget === 'draft'
  const report = collectValidationReport(session, v, {
    targetPlatform: opts.targetPlatform,
    includeDraft: incDraft,
    clipName: opts.clipName
  })
  const filesToWrite = await collectFilesToWrite(ctx, { session, v, includeDraft: incDraft })
  return ok({ v, effectiveTarget, report, filesToWrite })
}

/** 纯只读执行 Bedrock/Java 兼容性、逐骨缺失、Bezier 烘焙增量与草稿/磁盘差异校验（不写盘）。 */
export async function animValidateOp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  input: AnimValidateInput
): Promise<Result<AnimValidateResult>> {
  const res = await buildValidationContextReport(ctx, session, {
    target: input.target ?? 'auto',
    targetPlatform: input.targetPlatform ?? 'bedrock',
    includeDraft: false,
    clipName: input.clipName
  })
  if (!isOk(res)) return res
  const { v, effectiveTarget, report, filesToWrite } = res.value
  return ok({
    tabId: session.tabId,
    target: effectiveTarget,
    validated: true,
    readyToSave: !report.hasErrors,
    pendingDraft: v.hasDraft,
    filesToWrite,
    ...reportExtraFields(report)
  })
}
