/** 骨架预览人偶切换与骨骼挂件绑定解析用例（支持项目路径 / 内置武器预设 / 简易参考盒）。 */
import { randomBytes } from 'node:crypto'
import { relative, resolve } from 'node:path'
import { BUILTIN_PROP_PRESETS } from '@workbench/mc-model-anim-engine'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  AnimRigConfigInput,
  AnimRigConfigResult,
  SessionAttachmentState,
  SessionPreviewModelState
} from '../../../../shared/dto/studio-editor'
import { hasSymlinkEscape, isRealPathInsideDir } from '../assets'
import {
  ensureModelAnimRuntime,
  isAnimFilePath,
  stripExternalPreviewRawText,
  syncAnimMetaOp,
  writeAnimEditResult
} from '../model-anim'
import type { EditorRuntimeContext, EditorSession } from '../sessions'

const MIN_PROP_SCALE = 0.01
const MAX_PROP_SCALE = 32
const MAX_BOX_AXIS = 256

async function syncMetaAsRigResult(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  input: Parameters<typeof syncAnimMetaOp>[2]
): Promise<Result<AnimRigConfigResult>> {
  const res = await syncAnimMetaOp(ctx, session, input)
  return isOk(res) ? ok({ ...res.value }) : res
}

async function resolveSafeProjectAsset(
  ctx: EditorRuntimeContext,
  projectId: string,
  rawPath: string
): Promise<Result<{ readonly absPath: string; readonly relativePath: string }>> {
  const projRes = await ctx.deps.projectOf(projectId)
  if (!isOk(projRes)) return projRes
  const projDir = projRes.value.dir
  const trimmed = rawPath.trim()
  const candidate =
    trimmed.startsWith('/') || /^[a-zA-Z]:/.test(trimmed)
      ? resolve(trimmed)
      : resolve(projDir, trimmed)
  if (
    !(await isRealPathInsideDir(projDir, candidate)) ||
    (await hasSymlinkEscape(projDir, candidate))
  ) {
    return fail('invalid', '文件不在当前项目目录内', { code: 'editor_file_outside_project' })
  }
  return ok({
    absPath: candidate,
    relativePath: relative(projDir, candidate).replaceAll('\\', '/')
  })
}

async function switchPreviewModel(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  input: AnimRigConfigInput
): Promise<Result<AnimRigConfigResult>> {
  let previewModel: SessionPreviewModelState | null = null
  if (input.previewVariant) {
    previewModel = { kind: 'builtin', variant: input.previewVariant, name: input.previewVariant }
  } else if (input.previewModelPath) {
    const safe = await resolveSafeProjectAsset(ctx, session.projectId, input.previewModelPath)
    if (!isOk(safe)) return safe
    previewModel = {
      kind: 'project',
      filePath: safe.value.absPath,
      relativePath: safe.value.relativePath
    }
  }
  return syncMetaAsRigResult(ctx, session, { tabId: session.tabId, previewModel })
}

function validatePropScale(scale: readonly [number, number, number] | undefined): Result<void> {
  if (!scale) return ok(undefined)
  for (const v of scale) {
    if (!Number.isFinite(v) || v < MIN_PROP_SCALE || v > MAX_PROP_SCALE) {
      return fail(
        'invalid',
        `挂件缩放 scale 各轴必须在 [${MIN_PROP_SCALE}, ${MAX_PROP_SCALE}] 内`,
        {
          code: 'invalid_request'
        }
      )
    }
  }
  return ok(undefined)
}

function validatePrimitiveBox(
  box: NonNullable<NonNullable<AnimRigConfigInput['propSpec']>['primitiveBox']>
): Result<void> {
  for (const v of box.size) {
    if (!Number.isFinite(v) || v <= 0 || v > MAX_BOX_AXIS) {
      return fail('invalid', `简易参考盒 size 各轴必须在 (0, ${MAX_BOX_AXIS}] 内`, {
        code: 'invalid_request'
      })
    }
  }
  if (box.pivotOffset && box.pivotOffset.some((v) => !Number.isFinite(v))) {
    return fail('invalid', '简易参考盒 pivotOffset 必须为有限数值', { code: 'invalid_request' })
  }
  return ok(undefined)
}

async function resolvePropSourcePatch(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  spec: NonNullable<AnimRigConfigInput['propSpec']>
): Promise<Result<Partial<SessionAttachmentState>>> {
  if (spec.filePath) {
    const safe = await resolveSafeProjectAsset(ctx, session.projectId, spec.filePath)
    return isOk(safe) ? ok({ sourceKind: 'project', filePath: safe.value.absPath }) : safe
  }
  if (spec.builtinPreset) {
    if (!BUILTIN_PROP_PRESETS.includes(spec.builtinPreset)) {
      return fail('invalid', `不支持的内置挂件预设：${String(spec.builtinPreset)}`, {
        code: 'invalid_request'
      })
    }
    return ok({ sourceKind: 'builtin_preset', builtinPreset: spec.builtinPreset })
  }
  if (spec.primitiveBox) {
    const boxRes = validatePrimitiveBox(spec.primitiveBox)
    if (!isOk(boxRes)) return boxRes
    const pb = spec.primitiveBox
    return ok({
      sourceKind: 'primitive_box',
      primitiveBox: {
        size: [...pb.size] as [number, number, number],
        ...(pb.pivotOffset ? { pivotOffset: [...pb.pivotOffset] as [number, number, number] } : {}),
        tipMarker: pb.tipMarker ?? true
      }
    })
  }
  return fail('invalid', '缺少挂件来源参数', { code: 'invalid_request' })
}

async function buildAttachmentStateFromSpec(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  spec: NonNullable<AnimRigConfigInput['propSpec']>
): Promise<Result<SessionAttachmentState>> {
  const sourceCount =
    Number(Boolean(spec.filePath)) +
    Number(Boolean(spec.builtinPreset)) +
    Number(Boolean(spec.primitiveBox))
  if (sourceCount !== 1) {
    return fail('invalid', '挂件来源 filePath、builtinPreset、primitiveBox 必须且仅能指定其一', {
      code: 'invalid_request'
    })
  }
  const scaleRes = validatePropScale(spec.scale)
  if (!isOk(scaleRes)) return scaleRes
  const patchRes = await resolvePropSourcePatch(ctx, session, spec)
  if (!isOk(patchRes)) return patchRes
  return ok({
    id: spec.id ?? `prop_${randomBytes(3).toString('hex')}`,
    targetBone: spec.targetBone,
    offset: spec.offset ?? ([0, 0, 0] as const),
    rotationDeg: spec.rotationDeg ?? ([0, 0, 0] as const),
    scale: spec.scale ?? ([1, 1, 1] as const),
    ...patchRes.value
  })
}

function resolveSessionDraftSource(session: EditorSession): {
  readonly targetSource: 'session_text' | 'mounted_anim' | 'sidecar_only'
  readonly mountedFilePath: string | null
  readonly liveAnimText: string | null
} {
  if (isAnimFilePath(session.filePath)) {
    return {
      targetSource: 'session_text',
      mountedFilePath: null,
      liveAnimText: session.currentText
    }
  }
  if (session.mountedAnim) {
    return {
      targetSource: 'mounted_anim',
      mountedFilePath: session.mountedAnim.filePath,
      liveAnimText: session.mountedAnim.currentText
    }
  }
  return { targetSource: 'sidecar_only', mountedFilePath: null, liveAnimText: null }
}

function commitAttachmentsUpdate(
  ctx: EditorRuntimeContext,
  opts: {
    readonly session: EditorSession
    readonly nextAttachments: readonly SessionAttachmentState[]
    readonly target: 'draft' | 'live'
    readonly label: string
  }
): Promise<Result<AnimRigConfigResult>> {
  const { session, nextAttachments, target, label } = opts
  if (target === 'draft') {
    const rt = ensureModelAnimRuntime(session)
    const src = resolveSessionDraftSource(session)
    writeAnimEditResult(ctx, session, {
      target: 'draft',
      label,
      targetSource: src.targetSource,
      mountedFilePath: src.mountedFilePath,
      liveAnimText: src.liveAnimText,
      nextAnimText:
        src.targetSource === 'sidecar_only' ? null : (rt.draft?.draftAnimText ?? src.liveAnimText),
      nextAttachments
    })
    return Promise.resolve(
      ok({
        tabId: session.tabId,
        target: 'draft',
        previewModel: stripExternalPreviewRawText(rt.previewModel),
        attachments: [...nextAttachments]
      })
    )
  }
  return syncMetaAsRigResult(ctx, session, {
    tabId: session.tabId,
    attachments: [...nextAttachments]
  })
}

export async function handleRigPreviewOrProp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  input: AnimRigConfigInput
): Promise<Result<AnimRigConfigResult>> {
  const rt = ensureModelAnimRuntime(session)
  if (input.action === 'switch_preview_model') return switchPreviewModel(ctx, session, input)
  const target = input.target ?? 'live'
  const baseAttachments =
    target === 'draft' && rt.draft?.draftAttachments ? rt.draft.draftAttachments : rt.attachments
  if (input.action === 'attach_prop' && input.propSpec) {
    const propRes = await buildAttachmentStateFromSpec(ctx, session, input.propSpec)
    if (!isOk(propRes)) return propRes
    const prop = propRes.value
    return commitAttachmentsUpdate(ctx, {
      session,
      nextAttachments: [...baseAttachments.filter((a) => a.id !== prop.id), prop],
      target,
      label: `AttachProp(${prop.id})`
    })
  }
  if (input.action === 'remove_prop' && input.propId) {
    return commitAttachmentsUpdate(ctx, {
      session,
      nextAttachments: baseAttachments.filter((a) => a.id !== input.propId),
      target,
      label: `RemoveProp(${input.propId})`
    })
  }
  return fail('invalid', '缺少预览或挂件参数', { code: 'invalid_request' })
}
