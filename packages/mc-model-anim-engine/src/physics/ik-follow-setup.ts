/** 区间 IK 附着烘焙准备辅助：目标链解析、参考节点查找、循环祖先防护与起始偏移自动采样。 */
import { evaluateClipPose, unwrapEulerPair } from '../animation'
import { fbikTipNameOf, needsVirtualDistalTip, type FbikRigContext } from '../ik'
import {
  findBoneNode,
  type AnimationClip,
  type BoneGroupNode,
  type BoneTrack,
  type EulerOrder,
  type LocatorNode,
  type RigBoneRole,
  type RigPhysicsMeta,
  type SceneDocument,
  type StanceBasePoseConfig,
  type Vec3
} from '../ir'
import { mat4Identity, mat4Invert, mat4TransformPoint, solveSceneForwardKinematics } from '../math'
import { composePoseWithStance } from '../rig'

export type IkFollowChain = 'arm_l' | 'arm_r' | 'leg_l' | 'leg_r'

export interface ResolvedChainSpec {
  readonly effectorBoneName: string
  readonly solverMode: 'two_bone' | 'ccd'
  readonly chainLength: number
  readonly poleVector?: Vec3
  readonly flexSplitBone?: string
  readonly flexSplitWeights?: readonly [number, number]
  readonly chainBoneNames: readonly string[]
}

interface ChainPreset {
  readonly id: string
  readonly roles: readonly RigBoneRole[]
  readonly fallback: string
  readonly defaultPole: Vec3
}

const CHAIN_PRESETS: Readonly<Record<IkFollowChain, ChainPreset>> = {
  arm_l: {
    id: 'left_arm',
    roles: ['hand_l', 'forearm_l', 'arm_l'],
    fallback: 'leftArm',
    defaultPole: [0, 0, 1]
  },
  arm_r: {
    id: 'right_arm',
    roles: ['hand_r', 'forearm_r', 'arm_r'],
    fallback: 'rightArm',
    defaultPole: [0, 0, 1]
  },
  leg_l: {
    id: 'left_leg',
    roles: ['foot_l', 'shin_l', 'thigh_l'],
    fallback: 'leftLeg',
    defaultPole: [0, 0, -1]
  },
  leg_r: {
    id: 'right_leg',
    roles: ['foot_r', 'shin_r', 'thigh_r'],
    fallback: 'rightLeg',
    defaultPole: [0, 0, -1]
  }
}

export function resolveTargetChainSpec(
  fbikDoc: SceneDocument,
  meta: RigPhysicsMeta,
  opts: {
    readonly doc: SceneDocument
    readonly chain: IkFollowChain
    readonly poleDirection?: Vec3
  }
): ResolvedChainSpec {
  const preset = CHAIN_PRESETS[opts.chain]
  const poleOverride = opts.poleDirection ? ([...opts.poleDirection] as Vec3) : undefined
  const ikChain = meta.ikChains.find((c) => c.id === preset.id)
  if (ikChain) {
    const tipName = fbikTipNameOf(ikChain.id)
    const hasTip = needsVirtualDistalTip(ikChain) && Boolean(fbikDoc.nodes[tipName])
    return {
      effectorBoneName: hasTip ? tipName : ikChain.effector,
      solverMode: ikChain.bones.length >= 2 ? 'two_bone' : 'ccd',
      chainLength: Math.max(1, ikChain.bones.length),
      poleVector: poleOverride ?? ikChain.poleVector,
      flexSplitBone: ikChain.flexSplitBone,
      flexSplitWeights: ikChain.flexSplitWeights,
      chainBoneNames: [
        ...ikChain.bones,
        ...(ikChain.flexSplitBone ? [ikChain.flexSplitBone] : []),
        ikChain.effector
      ]
    }
  }
  const matched = preset.roles
    .map((role) => Object.entries(meta.boneRoles).find(([, r]) => r === role)?.[0])
    .filter((n): n is string => Boolean(n))
  if (matched[0]) {
    return {
      effectorBoneName: matched[0],
      solverMode: 'two_bone',
      chainLength: 2,
      poleVector: poleOverride ?? preset.defaultPole,
      chainBoneNames: matched
    }
  }
  const fb = findBoneNode(opts.doc, preset.fallback)
  if (!fb) throw new RangeError(`未找到目标 IK 链对应的骨骼：${opts.chain}`)
  return {
    effectorBoneName: fb.name,
    solverMode: 'ccd',
    chainLength: 1,
    poleVector: poleOverride ?? preset.defaultPole,
    chainBoneNames: [fb.name]
  }
}

export function findReferenceNode(
  doc: SceneDocument,
  referenceBone: string
): BoneGroupNode | LocatorNode {
  const lower = referenceBone.toLowerCase()
  for (const node of Object.values(doc.nodes)) {
    if ((node.kind === 'group' || node.kind === 'locator') && node.name.toLowerCase() === lower) {
      return node
    }
  }
  throw new RangeError(`未找到参考骨骼：${referenceBone}`)
}

function addBoneIds(doc: SceneDocument, names: readonly string[], out: Set<string>): void {
  for (const name of names) {
    const node = findBoneNode(doc, name)
    if (node) out.add(node.id)
  }
}

export function assertNoCircularDependency(
  doc: SceneDocument,
  meta: RigPhysicsMeta,
  opts: {
    readonly spec: ResolvedChainSpec
    readonly refNode: BoneGroupNode | LocatorNode
    readonly lockTorso: boolean
  }
): void {
  const controlled = new Set<string>()
  addBoneIds(doc, opts.spec.chainBoneNames, controlled)
  if (!opts.lockTorso) {
    addBoneIds(doc, meta.spineChain ?? [], controlled)
    const torso = Object.entries(meta.boneRoles).filter(([, r]) => r === 'spine' || r === 'chest')
    addBoneIds(
      doc,
      torso.map(([n]) => n),
      controlled
    )
  }
  const visited = new Set<string>()
  for (let curId: string | null = opts.refNode.id; curId && !visited.has(curId);) {
    if (controlled.has(curId)) {
      const hint = opts.lockTorso
        ? '请更换不在目标 IK 链子树内的 referenceBone'
        : '请更换 referenceBone 或设置 lockTorso: true'
      throw new RangeError(
        `ik_follow 循环依赖：参考骨骼 "${opts.refNode.name}" 位于受控骨骼子树内，${hint}`
      )
    }
    visited.add(curId)
    curId = doc.nodes[curId]?.parentId ?? null
  }
}

export function buildSampleTimes(start: number, end: number, fps: number): number[] {
  const [lo, hi] = [Math.min(start, end), Math.max(start, end)]
  if (hi - lo <= 1e-6) return [lo]
  const step = 1 / Math.max(1, fps)
  const count = Math.max(1, Math.round((hi - lo) / step))
  return Array.from({ length: count + 1 }, (_, i) =>
    i === count ? hi : Number((lo + i * step).toFixed(6))
  )
}

export function resolveAutoLocalOffset(
  fbikDoc: SceneDocument,
  opts: { readonly clip: AnimationClip; readonly stanceBasePose?: StanceBasePoseConfig },
  ctx: {
    readonly spec: ResolvedChainSpec
    readonly refNode: BoneGroupNode | LocatorNode
    readonly startTimeSec: number
    readonly order: EulerOrder
  }
): Vec3 {
  const poses = evaluateClipPose(opts.clip, ctx.startTimeSec, {
    doc: fbikDoc,
    eulerOrder: ctx.order
  })
  composePoseWithStance(poses, opts.stanceBasePose, { doc: fbikDoc, eulerOrder: ctx.order })
  const fk = solveSceneForwardKinematics(fbikDoc, {
    poses,
    eulerOrder: ctx.order,
    includeLocators: true
  })
  const refFk = fk.get(ctx.refNode.id)
  const effLower = ctx.spec.effectorBoneName.toLowerCase()
  const effFk = [...fk.values()].find((entry) => entry.boneName.toLowerCase() === effLower)
  if (!refFk || !effFk) return [0, 0, 0]
  return mat4TransformPoint(mat4Invert(refFk.worldMat) ?? mat4Identity(), effFk.worldPos)
}

/** 计算目标链在 bind pose 下的自然最大可达半径（用于超距目标投影防奇异）。 */
export function resolveChainMaxReach(
  fbikCtx: FbikRigContext,
  spec: ResolvedChainSpec
): { readonly upperIdx: number; readonly maxReach: number } {
  const byLower = fbikCtx.hierarchy.indexByNameLower
  const upperIdx = byLower.get((spec.chainBoneNames[0] ?? '').toLowerCase()) ?? -1
  const effIdx = byLower.get(spec.effectorBoneName.toLowerCase()) ?? -1
  if (upperIdx < 0 || effIdx < 0) return { upperIdx, maxReach: 0 }
  const wp = fbikCtx.internal.restFk.worldPos
  const dist = (a: number, b: number): number =>
    Math.hypot(
      (wp[b * 3] ?? 0) - (wp[a * 3] ?? 0),
      (wp[b * 3 + 1] ?? 0) - (wp[a * 3 + 1] ?? 0),
      (wp[b * 3 + 2] ?? 0) - (wp[a * 3 + 2] ?? 0)
    )
  if (spec.flexSplitBone) return { upperIdx, maxReach: dist(upperIdx, effIdx) * 0.996 }
  const lowerIdx =
    spec.chainBoneNames.length >= 2
      ? (byLower.get((spec.chainBoneNames[1] ?? '').toLowerCase()) ?? -1)
      : -1
  const span =
    lowerIdx >= 0 ? dist(upperIdx, lowerIdx) + dist(lowerIdx, effIdx) : dist(upperIdx, effIdx)
  return { upperIdx, maxReach: span * 0.996 }
}

function readKfNumericRot(track: BoneTrack, idx: number): Vec3 | null {
  const dp = track.keyframes[idx]?.dataPoints[0]
  const raw = dp?.post ?? dp?.pre
  if (!raw) return null
  const [x, y, z] = raw
  return typeof x === 'number' && typeof y === 'number' && typeof z === 'number' ? [x, y, z] : null
}

function findSingleBoundarySeed(
  track: BoneTrack,
  bound: number,
  side: 'before' | 'after'
): Vec3 | null {
  let bestTime = side === 'before' ? -Infinity : Infinity
  let bestVec: Vec3 | null = null
  for (let i = 0; i < track.keyframes.length; i++) {
    const t = track.keyframes[i]?.time ?? 0
    const match =
      side === 'before' ? t < bound - 1e-4 && t > bestTime : t > bound + 1e-4 && t < bestTime
    if (!match) continue
    const v = readKfNumericRot(track, i)
    if (v) [bestTime, bestVec] = [t, v]
  }
  return bestVec
}

/** 查找旋转轨在 [lo, hi] 区间左右紧邻的外部关键帧欧拉值，供边界相位衔接。 */
export function findBoundarySeeds(
  clip: AnimationClip,
  boneName: string,
  range: readonly [number, number]
): { readonly prevSeed: Vec3 | null; readonly nextSeed: Vec3 | null } {
  const lower = boneName.toLowerCase()
  const track = clip.tracks.find(
    (tr) => tr.channel === 'rotation' && tr.boneName.toLowerCase() === lower
  )
  if (!track) return { prevSeed: null, nextSeed: null }
  return {
    prevSeed: findSingleBoundarySeed(track, range[0], 'before'),
    nextSeed: findSingleBoundarySeed(track, range[1], 'after')
  }
}

function shiftPointsByBoundaryPhase(out: Vec3[], prevSeed: Vec3, nextSeed: Vec3): void {
  const first = out[0] as Vec3
  const last = out[out.length - 1] as Vec3
  const s0 = Math.round((prevSeed[0] - first[0] + (nextSeed[0] - last[0])) / 720) * 360
  const s1 = Math.round((prevSeed[1] - first[1] + (nextSeed[1] - last[1])) / 720) * 360
  const s2 = Math.round((prevSeed[2] - first[2] + (nextSeed[2] - last[2])) / 720) * 360
  if (s0 === 0 && s1 === 0 && s2 === 0) return
  for (let i = 0; i < out.length; i++) {
    const p = out[i] as Vec3
    out[i] = [p[0] + s0, p[1] + s1, p[2] + s2]
  }
}

/** 对区间旋转采样序列做双向欧拉连续解缠，消除区间首尾与外部邻帧的 ±360° 瞬翻。 */
export function unwrapSeriesWithBoundaries(
  rawPoints: readonly Vec3[],
  seeds: { readonly prevSeed: Vec3 | null; readonly nextSeed: Vec3 | null },
  order: EulerOrder
): Vec3[] {
  const n = rawPoints.length
  if (n === 0) return []
  const out = new Array<Vec3>(n)
  if (!seeds.prevSeed && seeds.nextSeed) {
    let anchor: Vec3 = seeds.nextSeed
    for (let i = n - 1; i >= 0; i--) {
      anchor = unwrapEulerPair(anchor, rawPoints[i] as Vec3, order)
      out[i] = anchor
    }
    return out
  }
  let anchor: Vec3 | null = seeds.prevSeed
  for (let i = 0; i < n; i++) {
    const raw = rawPoints[i] as Vec3
    anchor = anchor ? unwrapEulerPair(anchor, raw, order) : raw
    out[i] = anchor
  }
  if (seeds.prevSeed && seeds.nextSeed) {
    shiftPointsByBoundaryPhase(out, seeds.prevSeed, seeds.nextSeed)
  }
  return out
}
