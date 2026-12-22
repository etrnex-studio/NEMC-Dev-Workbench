/** 程序化物理模拟用例：次级弹簧链、Transform 空间切换、解析抛物线瞄准与 Rapier 刚体抛接弹跳。 */
import {
  encodeBedrockAnimation,
  getFormatProfile,
  quatFromEuler,
  unbakeSamplesToBoneTracks,
  type AnimationClip,
  type SceneDocument,
  type StanceBasePoseConfig
} from '@workbench/mc-model-anim-engine'
import { bakeIkFollowToClip } from '@workbench/mc-model-anim-engine/physics'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  AnimSimulatePhysicsInput,
  AnimSimulatePhysicsResult,
  ModelAnimDraftSummary,
  SessionPreviewModelState,
  SimulatePhysicsRpcResult
} from '../../../../shared/dto/studio-editor'
import {
  attachExternalPreviewForRpc,
  ensureModelAnimRuntime,
  resolveModelAnimContext,
  writeAnimEditResult,
  type ResolvedModelAnimContext
} from '../model-anim'
import type { EditorRuntimeContext, EditorSession } from '../sessions'
import type { EditorRendererRpcPort } from '../studio-editor.ports'
import {
  mergePhysicsTracks,
  runAnalyticApexAim,
  runSecondaryOrSpaceSwitch,
  toLocalPhysicsSamples,
  type SimModeResult
} from './anim-ops.physics-tracks'

function unbakeRapierSamples(
  res: SimulatePhysicsRpcResult,
  opts: {
    readonly doc: SceneDocument
    readonly clip: AnimationClip
    readonly stanceBasePose?: StanceBasePoseConfig
    readonly input: AnimSimulatePhysicsInput
    readonly startTimeSec: number
    readonly endTimeSec: number
  }
): SimModeResult {
  const profile = getFormatProfile(opts.doc.formatId)
  const order = profile.eulerOrder
  const useQuatFk = Boolean(opts.stanceBasePose?.enabled || profile.quaternionInterpolation)
  const boneName = opts.input.boneName ?? ''
  const { samples, usedEulerComp } = toLocalPhysicsSamples({
    doc: opts.doc,
    boneName,
    worldSamples: res.samples.map((s) => ({
      time: Math.max(0, s.timeSec - opts.startTimeSec),
      position: s.position,
      rotationQuat: quatFromEuler(s.rotationDeg, order)
    })),
    clip: opts.clip,
    stanceBasePose: opts.stanceBasePose,
    eulerOrder: order,
    useQuatFk,
    launchTimeSec: opts.startTimeSec,
    bounceTimestampsSec: res.bounceTimestampsSec
  })
  const unbaked = unbakeSamplesToBoneTracks({
    samples,
    boneName,
    eulerOrder: order,
    posTolerance: opts.input.posTolerance,
    rotToleranceDeg: opts.input.rotToleranceDeg
  })
  return {
    nextClip: mergePhysicsTracks(opts.clip, [unbaked.posTrack, unbaked.rotTrack], {
      startTimeSec: opts.startTimeSec,
      endTimeSec: opts.endTimeSec,
      forceEulerRot: usedEulerComp
    }),
    apexTimeSec: res.apexTimeSec,
    apexPos: res.apexPos,
    bounceTimestampsSec: res.bounceTimestampsSec,
    keyframeCount: unbaked.keyframeCount,
    endTimeSec: opts.endTimeSec
  }
}

async function runRapierPhysicsViaRpc(
  ctx: EditorRuntimeContext,
  opts: {
    readonly tabId: string
    readonly rpc?: EditorRendererRpcPort
    readonly resolved: ResolvedModelAnimContext
    readonly clip: AnimationClip
    readonly previewModel: SessionPreviewModelState | null
    readonly input: AnimSimulatePhysicsInput
  }
): Promise<Result<SimModeResult>> {
  const { tabId, rpc, resolved, clip, previewModel, input } = opts
  const win = ctx.windows.windowOfTab(tabId)
  if (!win || !rpc) {
    return fail('invalid', '渲染器物理服务不可用', { code: 'editor_renderer_unavailable' })
  }
  const startTimeSec = input.startTimeSec ?? 0
  const endTimeSec = input.endTimeSec ?? Math.max(startTimeSec + 1, clip.length)
  const rpcRes = await rpc.request({
    windowId: win.windowId,
    tabId,
    method: 'model-anim:simulate-physics',
    params: {
      tabId,
      mode: input.mode === 'obb_bounce' ? 'obb_bounce' : 'throw_catch',
      boneName: input.boneName ?? '',
      clipName: clip.name,
      startTimeSec,
      endTimeSec,
      startPos: input.startPos,
      targetPos: input.targetPos,
      ...(input.arcHeightOffset !== undefined ? { arcHeightOffset: input.arcHeightOffset } : {}),
      initialVelocity: input.initialVelocity,
      initialAngularVelDeg: input.initialAngularVelDeg,
      gravityY: input.gravityY,
      groundY: input.groundY,
      restitution: input.restitution,
      friction: input.friction,
      animText: resolved.effectiveAnimText,
      sidecarJson: JSON.stringify(resolved.sidecar),
      previewModel
    }
  })
  if (!isOk(rpcRes)) return rpcRes
  return ok(
    unbakeRapierSamples(rpcRes.value, {
      doc: resolved.doc,
      clip,
      stanceBasePose: resolved.sidecar.stanceBasePose,
      input,
      startTimeSec,
      endTimeSec
    })
  )
}

function runIkFollowMode(
  v: ResolvedModelAnimContext,
  clip: AnimationClip,
  input: AnimSimulatePhysicsInput
): Result<SimModeResult> {
  const chain = input.chain
  const referenceBone = input.referenceBone ?? input.spaceReferenceBone
  if (!chain || !referenceBone) {
    return fail('invalid', 'ik_follow 模式必须指定 chain 与 referenceBone', {
      code: 'invalid_request'
    })
  }
  const startTimeSec = input.startTimeSec ?? 0
  const endTimeSec = input.endTimeSec ?? Math.max(startTimeSec + 1, clip.length)
  const effectiveLockedBones = [...(input.lockedBones ?? v.sidecar.rigMeta.lockedBones ?? [])]
  try {
    const nextClip = bakeIkFollowToClip({
      doc: v.doc,
      clip,
      rigMeta: v.sidecar.rigMeta,
      stanceBasePose: v.sidecar.stanceBasePose,
      chain,
      referenceBone,
      localOffset: input.localOffset,
      poleDirection: input.poleDirection,
      startTimeSec,
      endTimeSec,
      sampleFps: input.sampleFps ?? 30,
      rotToleranceDeg: input.rotToleranceDeg ?? 1.0,
      lockedBones: effectiveLockedBones,
      lockTorso: input.lockTorso
    })
    return ok({
      nextClip,
      apexTimeSec: null,
      apexPos: null,
      bounceTimestampsSec: [],
      keyframeCount: nextClip.tracks.reduce((s, t) => s + t.keyframes.length, 0),
      endTimeSec,
      effectiveLockedBones
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return fail('invalid', msg, { code: 'invalid_request' })
  }
}

function dispatchPhysicsMode(
  ctx: EditorRuntimeContext,
  opts: {
    readonly tabId: string
    readonly rpc?: EditorRendererRpcPort
    readonly v: ResolvedModelAnimContext
    readonly clip: AnimationClip
    readonly previewModel: SessionPreviewModelState | null
    readonly input: AnimSimulatePhysicsInput
  }
): Promise<Result<SimModeResult>> {
  const { input, v, clip } = opts
  if (input.mode === 'ik_follow') {
    return Promise.resolve(runIkFollowMode(v, clip, input))
  }
  if (input.mode === 'secondary_spring' || input.mode === 'space_switch') {
    return Promise.resolve(ok(runSecondaryOrSpaceSwitch(v, clip, input)))
  }
  if (input.mode === 'apex_aim') {
    return Promise.resolve(
      ok(
        runAnalyticApexAim({
          doc: v.doc,
          clip,
          input,
          stanceBasePose: v.sidecar.stanceBasePose
        })
      )
    )
  }
  return runRapierPhysicsViaRpc(ctx, {
    tabId: opts.tabId,
    rpc: opts.rpc,
    resolved: v,
    clip,
    previewModel: opts.previewModel,
    input
  })
}

async function preparePhysicsSnapshot(opts: {
  readonly ctx: EditorRuntimeContext
  readonly tabId: string
  readonly input: AnimSimulatePhysicsInput
  readonly target: 'draft' | 'live'
}) {
  const { ctx, tabId, input, target } = opts
  return ctx.sessions.serial(tabId, async () => {
    const current = ctx.sessions.get(tabId)
    if (!current) return fail('invalid', '会话已关闭', { code: 'editor_tab_not_found' })
    const resolvedRes = await resolveModelAnimContext(ctx, current, {
      target,
      clipName: input.clipName,
      requireClip: true
    })
    if (!isOk(resolvedRes)) return resolvedRes
    const v = resolvedRes.value
    if (!v.activeClip || !v.targetSource) {
      return fail('invalid', '未找到可用的动画剪辑', { code: 'studio_anim_clip_not_found' })
    }
    const previewModel = attachExternalPreviewForRpc(
      current,
      ensureModelAnimRuntime(current).previewModel
    )
    return ok({ v, clip: v.activeClip, targetSource: v.targetSource, previewModel })
  })
}

function commitPhysicsEdit(opts: {
  readonly ctx: EditorRuntimeContext
  readonly tabId: string
  readonly target: 'draft' | 'live'
  readonly input: AnimSimulatePhysicsInput
  readonly v: ResolvedModelAnimContext
  readonly nextText: string
}): Promise<Result<ModelAnimDraftSummary | null>> {
  const { ctx, tabId, target, input, v, nextText } = opts
  return ctx.sessions.serial<Result<ModelAnimDraftSummary | null>>(tabId, () => {
    const current = ctx.sessions.get(tabId)
    if (!current) {
      return Promise.resolve(fail('invalid', '会话已关闭', { code: 'editor_tab_not_found' }))
    }
    const summary = writeAnimEditResult(ctx, current, {
      target,
      label: `Physics:${input.mode}`,
      targetSource: v.targetSource ?? 'session_text',
      mountedFilePath: v.mountedFilePath,
      liveAnimText: v.liveAnimText,
      nextAnimText: nextText
    })
    return Promise.resolve(ok(summary))
  })
}

function validatePhysicsInput(input: AnimSimulatePhysicsInput): Result<void> {
  if (input.mode === 'ik_follow') {
    if (!input.chain) {
      return fail('invalid', 'ik_follow 模式必须指定目标四肢链 chain', { code: 'invalid_request' })
    }
    if (!input.referenceBone && !input.spaceReferenceBone) {
      return fail('invalid', 'ik_follow 模式必须指定参考骨骼 referenceBone', {
        code: 'invalid_request'
      })
    }
    return ok(undefined)
  }
  if (!input.boneName) {
    return fail('invalid', '缺少目标骨骼名称 boneName', { code: 'invalid_request' })
  }
  return ok(undefined)
}

/** 执行物理模拟（次级弹簧/区间 IK 附着/空间切换/弹道瞄准/Rapier 刚体抛接弹跳）并抽稀烘焙入草稿。 */
export async function animSimulatePhysicsOp(
  ctx: EditorRuntimeContext,
  opts: {
    readonly session: EditorSession
    readonly rpc?: EditorRendererRpcPort
    readonly input: AnimSimulatePhysicsInput
  }
): Promise<Result<AnimSimulatePhysicsResult>> {
  const { session, rpc, input } = opts
  const validRes = validatePhysicsInput(input)
  if (!isOk(validRes)) return validRes
  const target = input.target ?? 'draft'
  const snapRes = await preparePhysicsSnapshot({ ctx, tabId: session.tabId, input, target })
  if (!isOk(snapRes)) return snapRes
  const { v, clip, previewModel } = snapRes.value
  const simRes = await dispatchPhysicsMode(ctx, {
    tabId: session.tabId,
    rpc,
    v,
    clip,
    previewModel,
    input
  })
  if (!isOk(simRes)) return simRes
  const simOut = simRes.value
  const encoded = encodeBedrockAnimation(
    v.clips.map((c) => (c.name === simOut.nextClip.name ? simOut.nextClip : c)),
    { rawText: v.effectiveAnimText, preserveJsonc: true }
  )
  const commitRes = await commitPhysicsEdit({
    ctx,
    tabId: session.tabId,
    target,
    input,
    v,
    nextText: encoded.text
  })
  if (!isOk(commitRes)) return commitRes
  return ok({
    tabId: session.tabId,
    target,
    clipName: simOut.nextClip.name,
    mode: input.mode,
    boneName: input.boneName ?? input.chain ?? '',
    startTimeSec: input.startTimeSec ?? 0,
    endTimeSec: simOut.endTimeSec,
    apexTimeSec: simOut.apexTimeSec,
    apexPos: simOut.apexPos,
    bounceTimestampsSec: simOut.bounceTimestampsSec,
    keyframeCount: simOut.keyframeCount,
    posTolerance: input.posTolerance ?? 0.15,
    rotToleranceDeg: input.rotToleranceDeg ?? 1.0,
    ...(simOut.effectiveLockedBones ? { effectiveLockedBones: simOut.effectiveLockedBones } : {}),
    draftSummary: commitRes.value
  })
}
