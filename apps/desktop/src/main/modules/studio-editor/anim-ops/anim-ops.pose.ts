/** 语义化 FBIK 姿态编排、LCA 骨盆位移转写、锁定骨双层拦截与工作区复用管线。 */
import {
  augmentDocWithDistalTips,
  composePoseWithStance,
  createFbikRigContext,
  createFbikWorkspace,
  evaluateClipPose,
  getFormatProfile,
  solveFullBodyIk,
  solveSceneFkIntoBuffers,
  type AnimationClip,
  type EulerOrder,
  type EvaluatedBonePose,
  type FbikRigContext,
  type FbikWorkspace,
  type RigPhysicsMeta,
  type SceneDocument,
  type StanceBasePoseConfig
} from '@workbench/mc-model-anim-engine'
import type { AnimPoseIkInput } from '../../../../shared/dto/studio-editor'
import {
  applyGroundFeetShift,
  buildFbikEffectors,
  buildSolveOptions,
  findBoneByRoleOrName,
  findGroundShiftBone
} from './anim-ops.ik'
import { collectResetBones, commitSolvedPoses, mirrorSolvedPoses } from './anim-ops.inspect'
import {
  applyPelvisLcaShift,
  collectSolvedPoseEntries,
  resetRunnerContextForFrame
} from './anim-ops.pose-extract'

export type PoseFrameInput = Pick<
  AnimPoseIkInput,
  | 'pelvis'
  | 'chest'
  | 'head'
  | 'limbs'
  | 'groundFeet'
  | 'lockTorso'
  | 'lockedBones'
  | 'mirror'
  | 'resetLocal'
  | 'interpolation'
>

export interface ReusableFbikRunner {
  readonly fbikDoc: SceneDocument
  readonly fbikCtx: FbikRigContext
  readonly ws: FbikWorkspace
  readonly baseStiffness: Float64Array
  readonly prePos: Float64Array
  readonly preQuats: Float64Array
}

export interface SolvedPoseFrameOutput {
  readonly nextPoses: Map<string, EvaluatedBonePose>
  readonly solvedBones: Set<string>
  readonly changedChannels: Map<string, { position?: boolean; rotation?: boolean }>
  readonly clampingWarnings: readonly string[]
  readonly pelvisDeltaY: number
  readonly effectiveLockedBones: readonly string[]
  readonly lockedSet: ReadonlySet<string>
}

export interface SolvePoseIkOutput {
  readonly clip: AnimationClip
  readonly solvedBones: readonly string[]
  readonly effectiveLockedBones: readonly string[]
  readonly clampingWarnings: readonly string[]
  readonly pelvisDeltaY: number
}

function applyPostGroundAndMirror(opts: {
  readonly doc: SceneDocument
  readonly rigMeta: RigPhysicsMeta
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly frameInput: PoseFrameInput
  readonly pelvisName: string | null
  readonly lockedSet: ReadonlySet<string>
  readonly order: EulerOrder
  readonly nextPoses: Map<string, EvaluatedBonePose>
  readonly solvedBones: Set<string>
  readonly changedChannels: Map<string, { position?: boolean; rotation?: boolean }>
}): number {
  const groundBoneName = opts.frameInput.groundFeet
    ? findGroundShiftBone(opts.doc, opts.rigMeta, opts.pelvisName)
    : null
  const pelvisDeltaY = opts.frameInput.groundFeet
    ? applyGroundFeetShift({ ...opts, groundBoneName, poses: opts.nextPoses })
    : 0
  if (pelvisDeltaY !== 0 && groundBoneName) {
    opts.solvedBones.add(groundBoneName)
    opts.changedChannels.set(groundBoneName, {
      ...opts.changedChannels.get(groundBoneName),
      position: true
    })
  }
  if (opts.frameInput.mirror) {
    const mirrored = mirrorSolvedPoses(opts.nextPoses, opts.frameInput.mirror, {
      order: opts.order,
      rigMeta: opts.rigMeta,
      lockedSet: opts.lockedSet
    })
    for (const bName of mirrored) {
      opts.solvedBones.add(bName)
      const p = opts.nextPoses.get(bName)
      const ch = opts.changedChannels.get(bName) ?? {}
      if (p?.position) ch.position = true
      if (p?.rotationDeg) ch.rotation = true
      opts.changedChannels.set(bName, ch)
    }
  }
  return pelvisDeltaY
}

function prepareFrameInitialPoses(opts: {
  readonly doc: SceneDocument
  readonly sourceClip: AnimationClip
  readonly rigMeta: RigPhysicsMeta
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly resetLocal?: AnimPoseIkInput['resetLocal']
  readonly lockedSet: ReadonlySet<string>
  readonly order: EulerOrder
  readonly timeSec: number
}) {
  const clipPoses = evaluateClipPose(opts.sourceClip, opts.timeSec, {
    doc: opts.doc,
    eulerOrder: opts.order
  })
  const resetSet = opts.resetLocal
    ? collectResetBones(opts.doc, opts.rigMeta, opts.resetLocal)
    : new Set<string>()
  for (const bName of [...resetSet]) {
    if (opts.lockedSet.has(bName.toLowerCase())) {
      resetSet.delete(bName)
      continue
    }
    clipPoses.set(bName, {
      position: [0, 0, 0],
      rotationDeg: [0, 0, 0],
      rotationQuat: [0, 0, 0, 1]
    })
  }
  const composedPoses = new Map<string, EvaluatedBonePose>(clipPoses)
  composePoseWithStance(composedPoses, opts.stanceBasePose, {
    doc: opts.doc,
    eulerOrder: opts.order
  })
  return { clipPoses, resetSet, composedPoses }
}

/** 创建可跨多帧复用的 FBIK 运行器（单次构造 fbikDoc / FbikRigContext / FbikWorkspace 与预分配缓冲）。 */
export function createReusableFbikRunner(
  doc: SceneDocument,
  rigMeta: RigPhysicsMeta,
  opts: { readonly order: EulerOrder; readonly maxEffectors: number }
): ReusableFbikRunner {
  const fbikDoc = augmentDocWithDistalTips(doc, rigMeta)
  const fbikCtx = createFbikRigContext(fbikDoc, rigMeta, {
    eulerOrder: opts.order,
    lockedBones: []
  })
  const count = fbikCtx.hierarchy.boneCount
  return {
    fbikDoc,
    fbikCtx,
    ws: createFbikWorkspace(count, Math.max(1, opts.maxEffectors)),
    baseStiffness: new Float64Array(fbikCtx.stiffness),
    prePos: new Float64Array(count * 3),
    preQuats: new Float64Array(count * 4)
  }
}

function executeFrameFbikSolve(
  runner: ReusableFbikRunner,
  opts: {
    readonly doc: SceneDocument
    readonly rigMeta: RigPhysicsMeta
    readonly composedPoses: ReadonlyMap<string, EvaluatedBonePose>
    readonly pelvisName: string | null
    readonly frameInput: PoseFrameInput
    readonly lockedSet: ReadonlySet<string>
    readonly order: EulerOrder
    readonly preserveBendHistory?: boolean
  }
) {
  const { fbikCtx } = runner
  applyPelvisLcaShift({ ...opts, fbikCtx, pelvis: opts.frameInput.pelvis })
  solveSceneFkIntoBuffers(
    fbikCtx.hierarchy,
    {
      localPos: fbikCtx.restLocalPos,
      localQuat: fbikCtx.restLocalQuats,
      localScale: fbikCtx.restLocalScale
    },
    fbikCtx.internal.restFk
  )
  const effectors = buildFbikEffectors(runner.fbikDoc, opts.rigMeta, {
    limbs: opts.frameInput.limbs,
    lockTorso: opts.frameInput.lockTorso
  })
  const baseOpts = buildSolveOptions(opts.frameInput, runner.ws, fbikCtx)
  return solveFullBodyIk(
    fbikCtx,
    effectors,
    opts.preserveBendHistory
      ? {
          ...baseOpts,
          initialLocalPos: fbikCtx.restLocalPos,
          initialLocalQuats: fbikCtx.restLocalQuats
        }
      : baseOpts
  )
}

function finalizeFrameSolvedPoses(opts: {
  readonly doc: SceneDocument
  readonly rigMeta: RigPhysicsMeta
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly frameInput: PoseFrameInput
  readonly pelvisName: string | null
  readonly runner: ReusableFbikRunner
  readonly solved: ReturnType<typeof solveFullBodyIk>
  readonly clipPoses: ReadonlyMap<string, EvaluatedBonePose>
  readonly resetSet: ReadonlySet<string>
  readonly effectiveLockedBones: readonly string[]
  readonly lockedSet: ReadonlySet<string>
  readonly order: EulerOrder
}): SolvedPoseFrameOutput {
  const nextPoses = new Map<string, EvaluatedBonePose>(opts.clipPoses)
  const solvedBones = new Set<string>(opts.resetSet)
  const changedChannels = new Map<string, { position?: boolean; rotation?: boolean }>()
  for (const bName of opts.resetSet) changedChannels.set(bName, { position: true, rotation: true })
  const clampingWarnings = collectSolvedPoseEntries({
    fbikCtx: opts.runner.fbikCtx,
    prePos: opts.runner.prePos,
    preQuats: opts.runner.preQuats,
    solved: opts.solved,
    rigMeta: opts.rigMeta,
    stanceBasePose: opts.stanceBasePose,
    headRotationDeg: opts.frameInput.head?.rotationDeg,
    lockedSet: opts.lockedSet,
    order: opts.order,
    nextPoses,
    solvedBones,
    changedChannels
  })
  const pelvisDeltaY = applyPostGroundAndMirror({
    ...opts,
    nextPoses,
    solvedBones,
    changedChannels
  })
  return {
    nextPoses,
    solvedBones,
    changedChannels,
    clampingWarnings,
    pelvisDeltaY,
    effectiveLockedBones: opts.effectiveLockedBones,
    lockedSet: opts.lockedSet
  }
}

/** 复用工作区执行单帧语义化 FBIK 求解（支持 3 段柔弯、LCA 骨盆位移与锁定骨双层硬拦截）。 */
export function solvePoseFrameWithRunner(
  runner: ReusableFbikRunner,
  opts: {
    readonly doc: SceneDocument
    readonly sourceClip: AnimationClip
    readonly rigMeta: RigPhysicsMeta
    readonly stanceBasePose?: StanceBasePoseConfig
    readonly frameInput: PoseFrameInput
    readonly defaultLockedBones: readonly string[]
    readonly order: EulerOrder
    readonly timeSec: number
    readonly preserveBendHistory?: boolean
  }
): SolvedPoseFrameOutput {
  const effectiveLockedBones = opts.frameInput.lockedBones ?? opts.defaultLockedBones
  const lockedSet = new Set(effectiveLockedBones.map((n) => n.toLowerCase()))
  const { clipPoses, resetSet, composedPoses } = prepareFrameInitialPoses({
    ...opts,
    resetLocal: opts.frameInput.resetLocal,
    lockedSet
  })
  resetRunnerContextForFrame(runner, composedPoses, effectiveLockedBones)
  runner.prePos.set(runner.fbikCtx.restLocalPos)
  runner.preQuats.set(runner.fbikCtx.restLocalQuats)
  const pelvisName = findBoneByRoleOrName({
    doc: opts.doc,
    meta: opts.rigMeta,
    roles: ['pelvis'],
    fallbackNames: ['waist', 'body', 'root']
  })
  const solved = executeFrameFbikSolve(runner, { ...opts, composedPoses, pelvisName, lockedSet })
  return finalizeFrameSolvedPoses({
    ...opts,
    pelvisName,
    runner,
    solved,
    clipPoses,
    resetSet,
    effectiveLockedBones,
    lockedSet
  })
}

/** 结合 FBIK、局部复位、双脚接地、锁定骨拦截与左右镜像求解并写入关键帧。 */
export function solvePoseIkAndCommit(opts: {
  readonly doc: SceneDocument
  readonly clip: AnimationClip
  readonly rigMeta: RigPhysicsMeta
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly input: AnimPoseIkInput
}): SolvePoseIkOutput {
  const order = getFormatProfile(opts.doc.formatId).eulerOrder
  const timeSec = opts.input.timeSec ?? 0
  const runner = createReusableFbikRunner(opts.doc, opts.rigMeta, {
    order,
    maxEffectors: Math.max(1, opts.input.limbs?.length ?? 0)
  })
  const frameOut = solvePoseFrameWithRunner(runner, {
    doc: opts.doc,
    sourceClip: opts.clip,
    rigMeta: opts.rigMeta,
    stanceBasePose: opts.stanceBasePose,
    frameInput: opts.input,
    defaultLockedBones: opts.rigMeta.lockedBones ?? [],
    order,
    timeSec
  })
  const nextClip = commitSolvedPoses(opts.clip, frameOut.nextPoses, {
    commitAll: Boolean(opts.input.mirror),
    solvedBones: frameOut.solvedBones,
    changedChannels: opts.input.mirror ? undefined : frameOut.changedChannels,
    lockedSet: frameOut.lockedSet,
    timeSec,
    interpolation: opts.input.interpolation ?? 'linear'
  })
  return {
    clip: nextClip,
    solvedBones: [...frameOut.solvedBones],
    effectiveLockedBones: frameOut.effectiveLockedBones,
    clampingWarnings: frameOut.clampingWarnings,
    pelvisDeltaY: frameOut.pelvisDeltaY
  }
}
