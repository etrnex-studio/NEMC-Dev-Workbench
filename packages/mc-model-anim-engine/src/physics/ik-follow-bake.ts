/** 区间 IK 附着烘焙：令目标四肢末端在时间区间内随参考骨骼偏移连续求解并仅合并旋转轨。 */
import { evaluateClipPose, type EvaluatedBonePose } from '../animation'
import {
  augmentDocWithDistalTips,
  clampEulerWithLimit,
  createFbikRigContext,
  createFbikWorkspace,
  isVirtualDistalTipName,
  solveFullBodyIk,
  type FbikEffector,
  type FbikRigContext,
  type FbikWorkspace
} from '../ik'
import type {
  AnimationClip,
  BoneGroupNode,
  BoneTrack,
  EulerOrder,
  LocatorNode,
  Mat4Tuple,
  RigPhysicsMeta,
  SceneDocument,
  StanceBasePoseConfig,
  Vec3,
  Vec4
} from '../ir'
import {
  eulerFromQuat,
  mat4Identity,
  mat4TransformPoint,
  quatFromEuler,
  quatMultiply,
  quatNormalize,
  solveSceneFkIntoBuffers,
  solveSceneForwardKinematics,
  type FkBonePoseInput
} from '../math'
import { getFormatProfile } from '../profile'
import { composePoseWithStance, inferRigPhysicsMeta, subtractStanceFromBoneDelta } from '../rig'
import {
  assertNoCircularDependency,
  buildSampleTimes,
  findBoundarySeeds,
  findReferenceNode,
  resolveAutoLocalOffset,
  resolveChainMaxReach,
  resolveTargetChainSpec,
  unwrapSeriesWithBoundaries,
  type IkFollowChain,
  type ResolvedChainSpec
} from './ik-follow-setup'
import { decimateRotSeriesRdp, mergeRotationTrackRange } from './secondary-spring-bake'

export type { IkFollowChain }

export interface BakeIkFollowOptions {
  readonly doc: SceneDocument
  readonly clip: AnimationClip
  readonly rigMeta?: RigPhysicsMeta
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly chain: IkFollowChain
  readonly referenceBone: string
  readonly localOffset?: Vec3
  readonly poleDirection?: Vec3
  readonly startTimeSec: number
  readonly endTimeSec: number
  readonly sampleFps?: number
  readonly rotToleranceDeg?: number
  readonly lockedBones?: readonly string[]
  readonly lockTorso?: boolean
}

interface FramePoseBuffers {
  readonly pos: Float64Array
  readonly quat: Float64Array
  readonly scale: Float64Array
}

interface IkFollowRunCtx {
  readonly opts: BakeIkFollowOptions
  readonly fbikCtx: FbikRigContext
  readonly ws: FbikWorkspace
  readonly spec: ResolvedChainSpec
  readonly refNode: BoneGroupNode | LocatorNode
  readonly localOffset: Vec3
  readonly times: readonly number[]
  readonly lockedLowerSet: ReadonlySet<string>
  readonly lockTorso: boolean
  readonly order: EulerOrder
  readonly upperIdx: number
  readonly maxReach: number
}

const quatConj = (q: Vec4): Vec4 => [-q[0], -q[1], -q[2], q[3]]
const quatAbsDot = (a: Vec4, b: Vec4): number =>
  Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])
const readQuat = (buf: Float64Array, q4: number): Vec4 => [
  buf[q4] ?? 0,
  buf[q4 + 1] ?? 0,
  buf[q4 + 2] ?? 0,
  buf[q4 + 3] ?? 1
]
const wrapDeg180 = (deg: number): number => {
  const w = ((((deg + 180) % 360) + 360) % 360) - 180
  return w === -180 && deg > 0 ? 180 : w
}
const wrapVec3 = (v: Vec3): Vec3 => [wrapDeg180(v[0]), wrapDeg180(v[1]), wrapDeg180(v[2])]

function applySinglePoseBuffer(
  fbikCtx: FbikRigContext,
  entry: { readonly idx: number; readonly pose: FkBonePoseInput },
  buffers: FramePoseBuffers
): boolean {
  const [p3, q4] = [entry.idx * 3, entry.idx * 4]
  if (entry.pose.position) {
    for (let k = 0; k < 3; k++) {
      buffers.pos[p3 + k] = (buffers.pos[p3 + k] ?? 0) + (entry.pose.position[k] ?? 0)
    }
  }
  if (entry.pose.rotationQuat) {
    buffers.quat.set(
      quatNormalize(quatMultiply(readQuat(buffers.quat, q4), entry.pose.rotationQuat)),
      q4
    )
  } else if (entry.pose.rotationDeg) {
    const [be, d] = [fbikCtx.baseLocalEulers, entry.pose.rotationDeg]
    buffers.quat.set(
      quatFromEuler(
        [(be[p3] ?? 0) + d[0], (be[p3 + 1] ?? 0) + d[1], (be[p3 + 2] ?? 0) + d[2]],
        fbikCtx.eulerOrder
      ),
      q4
    )
  }
  if (entry.pose.scale) {
    buffers.scale.set(entry.pose.scale, p3)
    return true
  }
  return false
}

function loadFramePoseIntoBuffers(
  fbikCtx: FbikRigContext,
  poses: ReadonlyMap<string, FkBonePoseInput>,
  buffers: FramePoseBuffers
): void {
  buffers.pos.set(fbikCtx.hierarchy.baseLocalPos)
  buffers.quat.set(fbikCtx.hierarchy.baseLocalQuats)
  buffers.scale.fill(1)
  let hasScale = false
  for (const [name, pose] of poses.entries()) {
    const idx = fbikCtx.hierarchy.indexByNameLower.get(name.toLowerCase())
    if (idx !== undefined && applySinglePoseBuffer(fbikCtx, { idx, pose }, buffers)) {
      hasScale = true
    }
  }
  ;(fbikCtx as { hasCustomScale: boolean }).hasCustomScale = hasScale
}

function extractBoneRotationDeg(
  ctx: IkFollowRunCtx,
  meta: RigPhysicsMeta,
  info: { readonly boneName: string; readonly baseQuat: Vec4; readonly solvedQuat: Vec4 }
): Vec3 {
  let relQuat = quatNormalize(quatMultiply(quatConj(info.baseQuat), info.solvedQuat))
  const relRot = wrapVec3(eulerFromQuat(relQuat, ctx.order))
  const lower = info.boneName.toLowerCase()
  const limit =
    meta.jointLimits[info.boneName] ??
    Object.entries(meta.jointLimits).find(([k]) => k.toLowerCase() === lower)?.[1]
  if (limit) {
    const clamped = clampEulerWithLimit(relRot, limit)
    const clampedQuat = quatFromEuler(clamped, ctx.order)
    if (1 - Math.min(1, quatAbsDot(relQuat, clampedQuat)) > 1e-6) relQuat = clampedQuat
  }
  const stripped = subtractStanceFromBoneDelta(
    info.boneName,
    { rotationQuat: relQuat, eulerOrder: ctx.order },
    ctx.opts.stanceBasePose
  )
  return wrapVec3(stripped.rotationDeg ?? eulerFromQuat(relQuat, ctx.order))
}

function clampTargetToChainReach(ctx: IkFollowRunCtx, rawTarget: Vec3): Vec3 {
  if (ctx.upperIdx < 0 || ctx.maxReach <= 1e-4) return rawTarget
  const u3 = ctx.upperIdx * 3
  const wp = ctx.ws.fkWorkspace.worldPos
  const sx = wp[u3] ?? 0
  const sy = wp[u3 + 1] ?? 0
  const sz = wp[u3 + 2] ?? 0
  const dx = rawTarget[0] - sx
  const dy = rawTarget[1] - sy
  const dz = rawTarget[2] - sz
  const d = Math.hypot(dx, dy, dz)
  if (d <= ctx.maxReach || d <= 1e-6) return rawTarget
  const s = ctx.maxReach / d
  return [sx + dx * s, sy + dy * s, sz + dz * s]
}

function resolveRefWorldMat(
  ctx: IkFollowRunCtx,
  composed: ReadonlyMap<string, EvaluatedBonePose>,
  buffers: FramePoseBuffers
): Mat4Tuple {
  const refIdx = ctx.fbikCtx.hierarchy.indexByNodeId.get(ctx.refNode.id)
  if (refIdx !== undefined) {
    solveSceneFkIntoBuffers(
      ctx.fbikCtx.hierarchy,
      { localPos: buffers.pos, localQuat: buffers.quat, localScale: buffers.scale },
      ctx.ws.fkWorkspace
    )
    const o = refIdx * 16
    return Array.from(
      { length: 16 },
      (_, k) => ctx.ws.fkWorkspace.worldMats[o + k] ?? 0
    ) as unknown as Mat4Tuple
  }
  const fk = solveSceneForwardKinematics(ctx.opts.doc, {
    poses: composed,
    eulerOrder: ctx.order,
    includeLocators: true
  })
  return fk.get(ctx.refNode.id)?.worldMat ?? mat4Identity()
}

function stepSingleIkFollowFrame(
  ctx: IkFollowRunCtx,
  t: number,
  state: { readonly buffers: FramePoseBuffers; readonly changedIndices: Set<number> }
): Float64Array {
  const clipPoses = evaluateClipPose(ctx.opts.clip, t, { doc: ctx.opts.doc, eulerOrder: ctx.order })
  const composed = new Map<string, EvaluatedBonePose>(clipPoses)
  composePoseWithStance(composed, ctx.opts.stanceBasePose, {
    doc: ctx.opts.doc,
    eulerOrder: ctx.order
  })
  loadFramePoseIntoBuffers(ctx.fbikCtx, composed, state.buffers)
  const refWorldMat = resolveRefWorldMat(ctx, composed, state.buffers)
  const rawTarget = mat4TransformPoint(refWorldMat, ctx.localOffset)
  const targetPos = clampTargetToChainReach(ctx, rawTarget)
  const effector: FbikEffector = {
    boneName: ctx.spec.effectorBoneName,
    targetPos,
    solverMode: ctx.spec.solverMode,
    chainLength: ctx.spec.chainLength,
    weight: 1,
    torsoFollow: !ctx.lockTorso,
    ...(ctx.spec.poleVector ? { poleVector: ctx.spec.poleVector } : {}),
    ...(ctx.spec.flexSplitBone ? { flexSplitBone: ctx.spec.flexSplitBone } : {}),
    ...(ctx.spec.flexSplitWeights ? { flexSplitWeights: ctx.spec.flexSplitWeights } : {})
  }
  const solved = solveFullBodyIk(ctx.fbikCtx, [effector], {
    workspace: ctx.ws,
    maxIterations: 24,
    tolerance: 1e-4,
    initialLocalPos: state.buffers.pos,
    initialLocalQuats: state.buffers.quat
  })
  for (let i = 0; i < ctx.fbikCtx.hierarchy.boneCount; i++) {
    const name = ctx.fbikCtx.hierarchy.boneNames[i]
    if (!name || isVirtualDistalTipName(name) || ctx.lockedLowerSet.has(name.toLowerCase()))
      continue
    const [sq, pq] = [readQuat(solved.localQuats, i * 4), readQuat(state.buffers.quat, i * 4)]
    const qDot = Math.abs(sq[0] * pq[0] + sq[1] * pq[1] + sq[2] * pq[2] + sq[3] * pq[3])
    if (1 - Math.min(1, qDot) > 1e-6) state.changedIndices.add(i)
  }
  return new Float64Array(solved.localQuats)
}

function mergeBakedIkFollowTracks(
  ctx: IkFollowRunCtx,
  meta: RigPhysicsMeta,
  solved: {
    readonly changedIndices: ReadonlySet<number>
    readonly frameQuats: readonly Float64Array[]
  }
): AnimationClip {
  const [lo, hi] = [ctx.times[0] ?? 0, ctx.times[ctx.times.length - 1] ?? ctx.opts.clip.length]
  const tol = ctx.opts.rotToleranceDeg ?? 1.0
  let tracks: BoneTrack[] = [...ctx.opts.clip.tracks]
  for (const boneIdx of solved.changedIndices) {
    const boneName = ctx.fbikCtx.hierarchy.boneNames[boneIdx]
    if (!boneName) continue
    const baseQuat = readQuat(ctx.fbikCtx.hierarchy.baseLocalQuats, boneIdx * 4)
    const rawPoints = solved.frameQuats.map((fq) =>
      extractBoneRotationDeg(ctx, meta, {
        boneName,
        baseQuat,
        solvedQuat: readQuat(fq, boneIdx * 4)
      })
    )
    const seeds = findBoundarySeeds(ctx.opts.clip, boneName, [lo, hi])
    const points = unwrapSeriesWithBoundaries(rawPoints, seeds, ctx.order)
    tracks = mergeRotationTrackRange(tracks, {
      boneName,
      keyframes: decimateRotSeriesRdp({
        times: ctx.times,
        points,
        toleranceDeg: tol,
        idPrefix: `kf_ikf_${boneIdx}`
      }),
      startTimeSec: lo,
      endTimeSec: hi
    })
  }
  return { ...ctx.opts.clip, length: Math.max(ctx.opts.clip.length, hi), tracks }
}

/** 在指定时间区间内将目标四肢 IK 末端附着至参考骨骼偏移并仅合并变动骨骼的 rotation 轨道。 */
export function bakeIkFollowToClip(opts: BakeIkFollowOptions): AnimationClip {
  const order = getFormatProfile(opts.doc.formatId).eulerOrder
  const rigMeta = opts.rigMeta ?? inferRigPhysicsMeta(opts.doc)
  const lockTorso = opts.lockTorso !== false
  const effectiveLocked = opts.lockedBones ?? rigMeta.lockedBones ?? []
  const fbikDoc = augmentDocWithDistalTips(opts.doc, rigMeta)
  const spec = resolveTargetChainSpec(fbikDoc, rigMeta, {
    doc: opts.doc,
    chain: opts.chain,
    poleDirection: opts.poleDirection
  })
  const refNode = findReferenceNode(opts.doc, opts.referenceBone)
  assertNoCircularDependency(opts.doc, rigMeta, { spec, refNode, lockTorso })
  const times = buildSampleTimes(opts.startTimeSec, opts.endTimeSec, opts.sampleFps ?? 30)
  const localOffset: Vec3 = opts.localOffset
    ? [opts.localOffset[0], opts.localOffset[1], opts.localOffset[2]]
    : resolveAutoLocalOffset(fbikDoc, opts, { spec, refNode, startTimeSec: times[0] ?? 0, order })
  const fbikCtx = createFbikRigContext(fbikDoc, rigMeta, {
    eulerOrder: order,
    lockedBones: effectiveLocked
  })
  for (const name of effectiveLocked) {
    const idx = fbikCtx.hierarchy.indexByNameLower.get(name.toLowerCase())
    if (idx !== undefined) fbikCtx.stiffness[idx] = 1
  }
  const { upperIdx, maxReach } = resolveChainMaxReach(fbikCtx, spec)
  const runCtx: IkFollowRunCtx = {
    opts,
    fbikCtx,
    ws: createFbikWorkspace(fbikCtx.hierarchy.boneCount, 1),
    spec,
    refNode,
    localOffset,
    times,
    lockedLowerSet: new Set(effectiveLocked.map((n) => n.toLowerCase())),
    lockTorso,
    order,
    upperIdx,
    maxReach
  }
  const buffers: FramePoseBuffers = {
    pos: new Float64Array(fbikCtx.hierarchy.boneCount * 3),
    quat: new Float64Array(fbikCtx.hierarchy.boneCount * 4),
    scale: fbikCtx.restLocalScale
  }
  const changedIndices = new Set<number>()
  const frameQuats = times.map((t) =>
    stepSingleIkFollowFrame(runCtx, t, { buffers, changedIndices })
  )
  return mergeBakedIkFollowTracks(runCtx, rigMeta, { changedIndices, frameQuats })
}
