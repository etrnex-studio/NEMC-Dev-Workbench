/** FBIK 求解结果抽取、关节限位钳位与站姿基态剥离辅助模块。 */
import {
  clampEulerWithLimit,
  eulerFromQuat,
  isVirtualDistalTipName,
  mat4Identity,
  mat4Invert,
  mat4TransformDirection,
  quatFromEuler,
  quatMultiply,
  quatNormalize,
  solveSceneForwardKinematics,
  subtractStanceFromBoneDelta,
  vec3Sub,
  type EulerOrder,
  type EvaluatedBonePose,
  type FbikRigContext,
  type FbikSolveResult,
  type FkBoneTransform,
  type RigPhysicsMeta,
  type SceneDocument,
  type SceneNodeId,
  type StanceBasePoseConfig,
  type Vec3,
  type Vec4
} from '@workbench/mc-model-anim-engine'
import type { AnimPoseIkInput } from '../../../../shared/dto/studio-editor'
import { findGroundShiftBone } from './anim-ops.ik'

const quatConj = (q: Vec4): Vec4 => [-q[0], -q[1], -q[2], q[3]]

const readQuatBuf = (buf: Float64Array, q4: number): Vec4 => [
  buf[q4] ?? 0,
  buf[q4 + 1] ?? 0,
  buf[q4 + 2] ?? 0,
  buf[q4 + 3] ?? 1
]

const readVec3Buf = (buf: Float64Array, p3: number): Vec3 => [
  buf[p3] ?? 0,
  buf[p3 + 1] ?? 0,
  buf[p3 + 2] ?? 0
]

function findJointLimit(meta: RigPhysicsMeta, boneName: string) {
  const exact = meta.jointLimits[boneName]
  if (exact) return exact
  const lower = boneName.toLowerCase()
  return Object.entries(meta.jointLimits).find(([k]) => k.toLowerCase() === lower)?.[1]
}

function resolveSolvedBoneQuat(opts: {
  readonly index: number
  readonly fbikCtx: FbikRigContext
  readonly preQuats: Float64Array
  readonly solved: FbikSolveResult
  readonly headRotationDeg?: readonly [number, number, number]
  readonly order: EulerOrder
}): { readonly baseQuat: Vec4; readonly solvedQuat: Vec4; readonly rotChanged: boolean } {
  const { index, fbikCtx, preQuats, solved, order } = opts
  const baseQuat = readQuatBuf(fbikCtx.hierarchy.baseLocalQuats, index * 4)
  const isHeadOverride = Boolean(opts.headRotationDeg && index === fbikCtx.headBoneIndex)
  const solvedQuat =
    isHeadOverride && opts.headRotationDeg
      ? quatNormalize(quatMultiply(baseQuat, quatFromEuler([...opts.headRotationDeg], order)))
      : readQuatBuf(solved.localQuats, index * 4)
  const pq = readQuatBuf(preQuats, index * 4)
  const qDot = Math.abs(
    solvedQuat[0] * pq[0] + solvedQuat[1] * pq[1] + solvedQuat[2] * pq[2] + solvedQuat[3] * pq[3]
  )
  return { baseQuat, solvedQuat, rotChanged: isHeadOverride || 1 - Math.min(1, qDot) > 1e-6 }
}

const wrapDeg180 = (deg: number): number => {
  const w = ((((deg + 180) % 360) + 360) % 360) - 180
  return w === -180 && deg > 0 ? 180 : w
}
const wrapVec3 = (v: Vec3): Vec3 => [wrapDeg180(v[0]), wrapDeg180(v[1]), wrapDeg180(v[2])]

function clampSolvedEuler(opts: {
  readonly boneName: string
  readonly baseQuat: Vec4
  readonly solvedQuat: Vec4
  readonly rigMeta: RigPhysicsMeta
  readonly order: EulerOrder
}): { readonly relQuat: Vec4; readonly relRot: Vec3; readonly warning: string | null } {
  const { boneName, baseQuat, solvedQuat, rigMeta, order } = opts
  const relQuat = quatNormalize(quatMultiply(quatConj(baseQuat), solvedQuat))
  const relRot = wrapVec3(eulerFromQuat(relQuat, order))
  const limit = findJointLimit(rigMeta, boneName)
  if (!limit) return { relQuat, relRot, warning: null }
  const clamped = clampEulerWithLimit(relRot, limit)
  const clampedQuat = quatFromEuler(clamped, order)
  const qDot = Math.abs(
    relQuat[0] * clampedQuat[0] +
      relQuat[1] * clampedQuat[1] +
      relQuat[2] * clampedQuat[2] +
      relQuat[3] * clampedQuat[3]
  )
  if (1 - Math.min(1, qDot) <= 1e-6) {
    return { relQuat, relRot: clamped, warning: null }
  }
  return {
    relQuat: clampedQuat,
    relRot: clamped,
    warning: `${boneName} 触发关节限位钳位`
  }
}

function extractSolvedBoneEntry(opts: {
  readonly index: number
  readonly boneName: string
  readonly fbikCtx: FbikRigContext
  readonly prePos: Float64Array
  readonly preQuats: Float64Array
  readonly solved: FbikSolveResult
  readonly rigMeta: RigPhysicsMeta
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly headRotationDeg?: readonly [number, number, number]
  readonly order: EulerOrder
}): {
  readonly pose: EvaluatedBonePose | null
  readonly warning: string | null
  readonly posChanged: boolean
  readonly rotChanged: boolean
} {
  const { index, boneName, fbikCtx, prePos, solved, order } = opts
  const sp = readVec3Buf(solved.localPos, index * 3)
  const pp = readVec3Buf(prePos, index * 3)
  const bp = readVec3Buf(fbikCtx.hierarchy.baseLocalPos, index * 3)
  const posChanged =
    Math.max(Math.abs(sp[0] - pp[0]), Math.abs(sp[1] - pp[1]), Math.abs(sp[2] - pp[2])) > 1e-4
  const { baseQuat, solvedQuat, rotChanged } = resolveSolvedBoneQuat(opts)
  if (!posChanged && !rotChanged) {
    return { pose: null, warning: null, posChanged: false, rotChanged: false }
  }
  const posDeltaFromBind: Vec3 = [sp[0] - bp[0], sp[1] - bp[1], sp[2] - bp[2]]
  const clamped = clampSolvedEuler({
    boneName,
    baseQuat,
    solvedQuat,
    rigMeta: opts.rigMeta,
    order
  })
  const stripped = subtractStanceFromBoneDelta(
    boneName,
    { position: posDeltaFromBind, rotationQuat: clamped.relQuat, eulerOrder: order },
    opts.stanceBasePose
  )
  const finalRot = stripped.rotationDeg ?? clamped.relRot
  return {
    warning: clamped.warning,
    posChanged,
    rotChanged,
    pose: {
      ...(posChanged ? { position: stripped.position ?? posDeltaFromBind } : {}),
      ...(rotChanged ? { rotationDeg: finalRot, rotationQuat: quatFromEuler(finalRot, order) } : {})
    }
  }
}

/** 抽取 FBIK 求解后全部未锁定骨骼的变动通道与局部姿态，并收集限位警告。 */
export function collectSolvedPoseEntries(opts: {
  readonly fbikCtx: FbikRigContext
  readonly prePos: Float64Array
  readonly preQuats: Float64Array
  readonly solved: FbikSolveResult
  readonly rigMeta: RigPhysicsMeta
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly headRotationDeg?: readonly [number, number, number]
  readonly lockedSet: ReadonlySet<string>
  readonly order: EulerOrder
  readonly nextPoses: Map<string, EvaluatedBonePose>
  readonly solvedBones: Set<string>
  readonly changedChannels: Map<string, { position?: boolean; rotation?: boolean }>
}): string[] {
  const warnings: string[] = []
  for (let i = 0; i < opts.fbikCtx.hierarchy.boneNames.length; i++) {
    const boneName = opts.fbikCtx.hierarchy.boneNames[i]
    if (!boneName || isVirtualDistalTipName(boneName)) continue
    if (opts.lockedSet.has(boneName.toLowerCase())) continue
    const ext = extractSolvedBoneEntry({ ...opts, index: i, boneName })
    if (ext.warning) warnings.push(ext.warning)
    if (ext.pose) {
      opts.solvedBones.add(boneName)
      const prev = opts.nextPoses.get(boneName)
      opts.nextPoses.set(boneName, { ...prev, ...ext.pose })
      const ch = opts.changedChannels.get(boneName) ?? {}
      if (ext.posChanged) ch.position = true
      if (ext.rotChanged) ch.rotation = true
      opts.changedChannels.set(boneName, ch)
    }
  }
  return warnings
}

function applySinglePoseToFbikRest(
  ctx: FbikRigContext,
  idx: number,
  pose: EvaluatedBonePose
): boolean {
  const p3 = idx * 3
  const q4 = idx * 4
  const { restLocalPos: lp, restLocalQuats: lq, baseLocalEulers: be } = ctx
  if (pose.position) {
    for (let k = 0; k < 3; k++) lp[p3 + k] = (lp[p3 + k] ?? 0) + (pose.position[k] ?? 0)
  }
  if (pose.rotationQuat) {
    lq.set(quatNormalize(quatMultiply(readQuatBuf(lq, q4), pose.rotationQuat)), q4)
  } else if (pose.rotationDeg) {
    const [dx, dy, dz] = pose.rotationDeg
    const e: Vec3 = [(be[p3] ?? 0) + dx, (be[p3 + 1] ?? 0) + dy, (be[p3 + 2] ?? 0) + dz]
    lq.set(quatFromEuler(e, ctx.eulerOrder), q4)
  }
  if (pose.scale) ctx.restLocalScale.set(pose.scale, p3)
  return Boolean(pose.scale)
}

/** 按单帧合成姿态与当帧锁定集合原地重置复用 FBIK 上下文缓冲区。 */
export function resetRunnerContextForFrame(
  runner: { readonly fbikCtx: FbikRigContext; readonly baseStiffness: Float64Array },
  composedPoses: ReadonlyMap<string, EvaluatedBonePose>,
  effectiveLocked: readonly string[]
): void {
  const ctx = runner.fbikCtx
  ctx.restLocalPos.set(ctx.hierarchy.baseLocalPos)
  ctx.restLocalQuats.set(ctx.hierarchy.baseLocalQuats)
  ctx.restLocalScale.fill(1)
  let hasScale = false
  for (const [name, pose] of composedPoses.entries()) {
    const idx = ctx.hierarchy.indexByNameLower.get(name.toLowerCase())
    if (idx !== undefined && applySinglePoseToFbikRest(ctx, idx, pose)) hasScale = true
  }
  ;(ctx as { hasCustomScale: boolean }).hasCustomScale = hasScale
  ctx.internal.lockedMask.fill(0)
  ctx.stiffness.set(runner.baseStiffness)
  for (const name of effectiveLocked) {
    const idx = ctx.hierarchy.indexByNameLower.get(name.toLowerCase())
    if (idx === undefined) continue
    ctx.internal.lockedMask[idx] = 1
    ctx.stiffness[idx] = 1
  }
}

function lookupFbikIndex(ctx: FbikRigContext, name: string): number | undefined {
  return ctx.indexByName.get(name) ?? ctx.hierarchy.indexByNameLower.get(name.toLowerCase())
}

function computePelvisDeltaWorld(opts: {
  readonly fbikCtx: FbikRigContext
  readonly fk: ReadonlyMap<SceneNodeId, FkBoneTransform>
  readonly refName: string
  readonly shiftFk: FkBoneTransform
  readonly pelvis: NonNullable<AnimPoseIkInput['pelvis']>
}): Vec3 {
  let dx = 0
  let dy = 0
  let dz = 0
  if (opts.pelvis.targetWorld) {
    const refIdx = lookupFbikIndex(opts.fbikCtx, opts.refName)
    const refNodeId = refIdx !== undefined ? opts.fbikCtx.hierarchy.nodeIds[refIdx] : undefined
    const refFk = (refNodeId ? opts.fk.get(refNodeId) : undefined) ?? opts.shiftFk
    const diff = vec3Sub([...opts.pelvis.targetWorld], refFk.worldPos)
    dx += diff[0]
    dy += diff[1]
    dz += diff[2]
  }
  if (opts.pelvis.positionOffset) {
    dx += opts.pelvis.positionOffset[0]
    dy += opts.pelvis.positionOffset[1]
    dz += opts.pelvis.positionOffset[2]
  }
  return [dx, dy, dz]
}

function resolveShiftTarget(opts: {
  readonly doc: SceneDocument
  readonly rigMeta: RigPhysicsMeta
  readonly fbikCtx: FbikRigContext
  readonly pelvisName: string | null
  readonly lockedSet: ReadonlySet<string>
}): { readonly shiftName: string; readonly shiftIdx: number } | null {
  const shiftName = findGroundShiftBone(opts.doc, opts.rigMeta, opts.pelvisName)
  if (!shiftName || opts.lockedSet.has(shiftName.toLowerCase())) return null
  const shiftIdx = lookupFbikIndex(opts.fbikCtx, shiftName)
  return shiftIdx !== undefined ? { shiftName, shiftIdx } : null
}

/** 通过 LCA 公共祖先骨骼精确转写骨盆世界目标与位移偏移，避免上下身脱节。 */
export function applyPelvisLcaShift(opts: {
  readonly doc: SceneDocument
  readonly rigMeta: RigPhysicsMeta
  readonly fbikCtx: FbikRigContext
  readonly composedPoses: ReadonlyMap<string, EvaluatedBonePose>
  readonly pelvisName: string | null
  readonly pelvis?: AnimPoseIkInput['pelvis']
  readonly lockedSet: ReadonlySet<string>
  readonly order: EulerOrder
}): void {
  const { doc, fbikCtx, pelvisName, pelvis } = opts
  if (!pelvis || (!pelvis.targetWorld && !pelvis.positionOffset)) return
  const target = resolveShiftTarget(opts)
  if (!target) return
  const fk = solveSceneForwardKinematics(doc, { poses: opts.composedPoses, eulerOrder: opts.order })
  const shiftNodeId = fbikCtx.hierarchy.nodeIds[target.shiftIdx]
  const shiftFk = shiftNodeId ? fk.get(shiftNodeId) : undefined
  if (!shiftFk) return
  const deltaWorld = computePelvisDeltaWorld({
    fbikCtx,
    fk,
    refName: pelvisName ?? target.shiftName,
    shiftFk,
    pelvis
  })
  const invParent = mat4Invert(shiftFk.parentWorldMat) ?? mat4Identity()
  const deltaLocal = mat4TransformDirection(invParent, deltaWorld)
  const s3 = target.shiftIdx * 3
  for (let k = 0; k < 3; k++) {
    fbikCtx.restLocalPos[s3 + k] = (fbikCtx.restLocalPos[s3 + k] ?? 0) + (deltaLocal[k] ?? 0)
  }
}
