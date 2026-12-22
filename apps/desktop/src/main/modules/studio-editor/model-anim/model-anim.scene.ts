/** 模型会话场景文档解析与按会话缓存（支持 builtin / external / project / animation 回退）。 */
import { readFile, stat } from 'node:fs/promises'
import {
  buildProceduralPlayerRigDocument,
  decodeBedrockAnimation,
  decodeSceneByFormat,
  diagnoseClipBoneMatch,
  diagnoseClipExportCompatibility,
  inspectBedrockRuntimeCompat,
  normalizeClipsForBedrockRuntime,
  validateCombatFrames,
  validateRigSidecarDocument,
  type AnimationClip,
  type ModelFormatId,
  type RigSidecarDocument,
  type SceneDocument
} from '@workbench/mc-model-anim-engine'
import { isOk } from '@workbench/shared'
import type {
  AnimExportTargetPlatform,
  AnimValidationIssue,
  BedrockBakeEstimate,
  BedrockClipBakeEstimate,
  MissingRigBoneDetail
} from '../../../../shared/dto/studio-editor'
import { isRealPathInsideDir } from '../assets'
import {
  parseVirtualBuiltinVariant,
  type EditorRuntimeContext,
  type EditorSession
} from '../sessions'
import { modelLoadOp } from './model-anim.load'
import { getExternalPreviewData } from './model-anim.virtual'

interface CachedSessionDoc {
  readonly key: string
  readonly resolvedPath: string | null
  readonly mtimeMs: number | null
  readonly doc: SceneDocument
}

const sessionDocCache = new WeakMap<EditorSession, CachedSessionDoc>()

export function isAnimFilePath(filePath: string): boolean {
  const lower = filePath.trim().toLowerCase().replaceAll('\\', '/')
  return (
    lower.endsWith('.animation.json') ||
    lower.endsWith('.animation_controllers.json') ||
    ((lower.startsWith('animations/') || lower.includes('/animations/')) && lower.endsWith('.json'))
  )
}

function inferFormatByPath(filePath: string): ModelFormatId {
  const lower = filePath.toLowerCase()
  if (lower.endsWith('.bbmodel')) return 'generic_mesh'
  if (lower.endsWith('.geo.json')) return 'bedrock_entity'
  return 'java_block'
}

function decodeModelTextByPath(filePath: string, text: string): SceneDocument {
  const formatId = inferFormatByPath(filePath)
  const primary = decodeSceneByFormat(formatId, text)
  if (formatId === 'bedrock_entity' && Object.keys(primary.document.nodes).length === 0) {
    return decodeSceneByFormat('geckolib4', text).document
  }
  return primary.document
}

function buildPreviewModelSig(session: EditorSession): string {
  const pm = session.modelAnimRuntime?.previewModel
  if (!pm) return ''
  return `${pm.kind}:${pm.variant ?? ''}:${pm.filePath ?? ''}:${pm.relativePath ?? ''}:${pm.contentHash ?? ''}`
}

async function resolveProjectPreviewDoc(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  filePath: string
): Promise<SceneDocument | null> {
  const projRes = await ctx.deps.projectOf(session.projectId)
  if (!isOk(projRes)) return null
  if (!(await isRealPathInsideDir(projRes.value.dir, filePath))) return null
  const st = await stat(filePath).catch(() => null)
  const key = `pm:${filePath}:${st?.mtimeMs ?? 0}:${st?.size ?? 0}`
  const hit = sessionDocCache.get(session)
  if (hit && hit.key === key) return hit.doc
  const txt = await readFile(filePath, 'utf8').catch(() => null)
  if (!txt) return null
  const doc = decodeModelTextByPath(filePath, txt)
  sessionDocCache.set(session, { key, resolvedPath: filePath, mtimeMs: st?.mtimeMs ?? null, doc })
  return doc
}

function resolveExternalPreviewDoc(
  session: EditorSession,
  fallbackName?: string | null
): SceneDocument | null {
  const ext = getExternalPreviewData(session)
  if (!ext?.rawText) return null
  const pathHint = ext.fileExt ?? fallbackName ?? 'external.geo.json'
  const key = `ext:${ext.contentHash}:${pathHint}`
  const hit = sessionDocCache.get(session)
  if (hit && hit.key === key) return hit.doc
  const doc = decodeModelTextByPath(pathHint, ext.rawText)
  sessionDocCache.set(session, { key, resolvedPath: null, mtimeMs: null, doc })
  return doc
}

async function resolvePreviewModelDoc(
  ctx: EditorRuntimeContext,
  session: EditorSession
): Promise<SceneDocument | null> {
  const preview = session.modelAnimRuntime?.previewModel
  if (!preview) return null
  if (preview.kind === 'builtin') {
    return buildProceduralPlayerRigDocument(preview.variant ?? 'steve')
  }
  if (preview.kind === 'external') return resolveExternalPreviewDoc(session, preview.name)
  if (preview.kind !== 'project' || !preview.filePath) return null
  return resolveProjectPreviewDoc(ctx, session, preview.filePath)
}

async function tryCachedAnimDoc(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  animKey: string
): Promise<SceneDocument | null> {
  const hit = sessionDocCache.get(session)
  if (!hit || hit.key !== animKey || !ctx.assetsCache.has(session.projectId)) return null
  if (!hit.resolvedPath) return hit.mtimeMs === null ? hit.doc : null
  const st = await stat(hit.resolvedPath).catch(() => null)
  return (st?.mtimeMs ?? null) === hit.mtimeMs ? hit.doc : null
}

async function resolveAnimSessionFallbackDoc(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  pmSig: string
): Promise<SceneDocument> {
  const animKey = `anim:${session.projectId}:${session.filePath}:${pmSig}`
  const cached = await tryCachedAnimDoc(ctx, session, animKey)
  if (cached) return cached
  const loaded = await modelLoadOp(ctx, session, { skipTextures: true })
  if (!isOk(loaded) || !loaded.value.context.resolvedModelText) {
    return buildProceduralPlayerRigDocument('steve')
  }
  const modelText = loaded.value.context.resolvedModelText
  const rPath = loaded.value.context.resolvedModelPath ?? null
  const doc = decodeModelTextByPath(rPath ?? 'model.geo.json', modelText)
  const mtimeMs = rPath ? ((await stat(rPath).catch(() => null))?.mtimeMs ?? null) : null
  sessionDocCache.set(session, { key: animKey, resolvedPath: rPath, mtimeMs, doc })
  return doc
}

export async function resolveSessionSceneDoc(
  ctx: EditorRuntimeContext,
  session: EditorSession
): Promise<SceneDocument> {
  const vVariant = parseVirtualBuiltinVariant(session.filePath)
  if (vVariant) return buildProceduralPlayerRigDocument(vVariant)
  const previewDoc = await resolvePreviewModelDoc(ctx, session)
  if (previewDoc) return previewDoc
  const pmSig = buildPreviewModelSig(session)
  if (!isAnimFilePath(session.filePath) && session.currentText.trim()) {
    const key = `self:${session.filePath}:${pmSig}:${session.currentText}`
    const hit = sessionDocCache.get(session)
    if (hit && hit.key === key) return hit.doc
    const doc = decodeModelTextByPath(session.filePath, session.currentText)
    sessionDocCache.set(session, { key, resolvedPath: session.filePath, mtimeMs: null, doc })
    return doc
  }
  return resolveAnimSessionFallbackDoc(ctx, session, pmSig)
}

const PLATFORM_MAP: Record<
  Exclude<AnimExportTargetPlatform, 'all'>,
  'bedrock' | 'geckolib4' | 'pal'
> = {
  bedrock: 'bedrock',
  geckolib4: 'geckolib4',
  player_animator: 'pal'
}

function countClipKeyframes(clip: AnimationClip): number {
  let total = 0
  for (const track of clip.tracks) total += track.keyframes.length
  return total
}

function computeClipBedrockBakeEstimate(clip: AnimationClip): BedrockClipBakeEstimate {
  const compat = inspectBedrockRuntimeCompat([clip])
  const originalKeyframes = countClipKeyframes(clip)
  if (!compat.hasBezier && !compat.hasIsolatedCatmullrom) {
    return {
      clipName: clip.name,
      hasBezier: false,
      hasIsolatedCatmullrom: false,
      originalKeyframes,
      bakedKeyframes: originalKeyframes,
      addedKeyframes: 0
    }
  }
  const normalized = normalizeClipsForBedrockRuntime([clip]).clips[0]
  const bakedKeyframes = normalized ? countClipKeyframes(normalized) : originalKeyframes
  return {
    clipName: clip.name,
    hasBezier: compat.hasBezier,
    hasIsolatedCatmullrom: compat.hasIsolatedCatmullrom,
    originalKeyframes,
    bakedKeyframes,
    addedKeyframes: Math.max(0, bakedKeyframes - originalKeyframes)
  }
}

function appendBedrockCompatIssues(
  clip: AnimationClip,
  issues: AnimValidationIssue[]
): BedrockClipBakeEstimate {
  const est = computeClipBedrockBakeEstimate(clip)
  if (est.hasBezier) {
    issues.push({
      severity: 'info',
      code: 'bedrock_bezier_will_bake_on_save',
      message: `剪辑 ${clip.name} 包含 bezier 关键帧，落盘 Bedrock 1.8.0 时将自动重采样为 linear（原 ${est.originalKeyframes} 帧，烘焙后 ${est.bakedKeyframes} 帧，预计新增 ${est.addedKeyframes} 帧）`,
      clipName: clip.name
    })
  }
  if (est.hasIsolatedCatmullrom) {
    issues.push({
      severity: 'info',
      code: 'bedrock_isolated_catmullrom_linearized',
      message: `剪辑 ${clip.name} 包含孤立单帧 catmullrom，落盘 Bedrock 1.8.0 时将自动降级为 linear`,
      clipName: clip.name
    })
  }
  return est
}

function appendClipBoneMatchIssues(
  doc: SceneDocument,
  clip: AnimationClip,
  out: {
    readonly issues: AnimValidationIssue[]
    readonly missingBonesByClip: Record<string, MissingRigBoneDetail[]>
  }
): void {
  const match = diagnoseClipBoneMatch(doc, clip)
  if (match.missedTracks.length === 0) return
  const details: MissingRigBoneDetail[] = []
  for (const missed of match.missedTracks) {
    details.push({
      boneName: missed.trackBone,
      kind: missed.kind,
      ...(missed.suggestedRigBone ? { suggestedRigBone: missed.suggestedRigBone } : {})
    })
    const hint = missed.suggestedRigBone ? `，建议改为 ${missed.suggestedRigBone}` : ''
    const isCase = missed.kind === 'case_mismatch'
    out.issues.push({
      severity: 'warning',
      code: isCase ? 'anim_bone_case_mismatch' : 'anim_missing_rig_bones',
      message: isCase
        ? `剪辑 ${clip.name} 骨骼 ${missed.trackBone} 与模型骨架大小写不一致${hint}`
        : `剪辑 ${clip.name} 轨道骨骼 ${missed.trackBone} 未匹配到模型骨骼${hint}`,
      clipName: clip.name,
      boneName: missed.trackBone,
      ...(missed.suggestedRigBone ? { suggestedRigBone: missed.suggestedRigBone } : {})
    })
  }
  out.missingBonesByClip[clip.name] = details
}

function collectClipValidationIssues(
  clip: AnimationClip,
  opts: {
    readonly doc: SceneDocument
    readonly rawDoc: SceneDocument
    readonly sidecar: RigSidecarDocument
    readonly targets: readonly ('bedrock' | 'geckolib4' | 'pal')[]
  },
  out: {
    readonly issues: AnimValidationIssue[]
    readonly missingBonesByClip: Record<string, MissingRigBoneDetail[]>
    readonly clipBakeEstimates: BedrockClipBakeEstimate[]
  }
): void {
  for (const t of opts.targets) {
    const checkDoc = t === 'bedrock' ? opts.rawDoc : opts.doc
    for (const d of diagnoseClipExportCompatibility(clip, t, checkDoc)) {
      out.issues.push({
        severity: d.severity,
        code: d.code,
        message: d.message,
        clipName: clip.name,
        ...(d.path ? { boneName: d.path } : {})
      })
    }
  }
  if (opts.targets.includes('bedrock')) {
    out.clipBakeEstimates.push(appendBedrockCompatIssues(clip, out.issues))
  }
  appendClipBoneMatchIssues(opts.doc, clip, out)
  for (const cfIssue of validateCombatFrames(opts.sidecar.combatFramesByClip?.[clip.name] ?? [])) {
    out.issues.push({
      severity: 'error',
      code: 'editor_combat_frame_invalid',
      message: cfIssue.message,
      clipName: clip.name
    })
  }
}

function summarizeBedrockBakeEstimate(
  byClip: readonly BedrockClipBakeEstimate[]
): BedrockBakeEstimate {
  let originalKeyframes = 0
  let bakedKeyframes = 0
  let hasBezier = false
  let hasIsolatedCatmullrom = false
  for (const item of byClip) {
    originalKeyframes += item.originalKeyframes
    bakedKeyframes += item.bakedKeyframes
    if (item.hasBezier) hasBezier = true
    if (item.hasIsolatedCatmullrom) hasIsolatedCatmullrom = true
  }
  return {
    hasBezier,
    hasIsolatedCatmullrom,
    originalKeyframes,
    bakedKeyframes,
    addedKeyframes: Math.max(0, bakedKeyframes - originalKeyframes),
    byClip
  }
}

export interface DetailedValidationReport {
  readonly issues: AnimValidationIssue[]
  readonly missingBonesByClip: Readonly<Record<string, readonly MissingRigBoneDetail[]>>
  readonly bedrockBakeEstimate: BedrockBakeEstimate | null
}

/** 汇总动画与骨架的结构化跨平台校验诊断、缺失骨清单与 Bedrock Bezier 烘焙帧数估算。 */
export function buildDetailedValidationReport(opts: {
  readonly doc: SceneDocument
  readonly rawDoc?: SceneDocument
  readonly animText: string
  readonly sidecar: RigSidecarDocument
  readonly targetPlatform: AnimExportTargetPlatform
  readonly clipName?: string
}): DetailedValidationReport {
  const issues: AnimValidationIssue[] = []
  const missingBonesByClip: Record<string, MissingRigBoneDetail[]> = {}
  const clipBakeEstimates: BedrockClipBakeEstimate[] = []
  const dec = opts.animText.trim()
    ? decodeBedrockAnimation(opts.animText)
    : { animations: [], diagnostics: [] }
  for (const d of dec.diagnostics) {
    issues.push({ severity: d.severity, code: d.code, message: d.message })
  }
  const sideValid = validateRigSidecarDocument(opts.sidecar)
  if (!sideValid.valid) {
    for (const msg of sideValid.errors) {
      issues.push({ severity: 'error', code: 'invalid_rig_sidecar', message: msg })
    }
  }
  const targets =
    opts.targetPlatform === 'all'
      ? (['bedrock', 'geckolib4', 'pal'] as const)
      : [PLATFORM_MAP[opts.targetPlatform]]
  const rawDoc = opts.rawDoc ?? opts.doc
  const clips = opts.clipName
    ? dec.animations.filter((c) => c.name === opts.clipName)
    : dec.animations
  for (const clip of clips) {
    collectClipValidationIssues(
      clip,
      { doc: opts.doc, rawDoc, sidecar: opts.sidecar, targets },
      { issues, missingBonesByClip, clipBakeEstimates }
    )
  }
  const bedrockBakeEstimate = targets.includes('bedrock')
    ? summarizeBedrockBakeEstimate(clipBakeEstimates)
    : null
  return { issues, missingBonesByClip, bedrockBakeEstimate }
}

/** 汇总动画与骨架的跨平台导出兼容性、骨骼匹配与战斗帧校验诊断列表。 */
export function buildValidationIssues(opts: {
  readonly doc: SceneDocument
  readonly rawDoc?: SceneDocument
  readonly animText: string
  readonly sidecar: RigSidecarDocument
  readonly targetPlatform: AnimExportTargetPlatform
  readonly clipName?: string
}): AnimValidationIssue[] {
  return buildDetailedValidationReport(opts).issues
}
