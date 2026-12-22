/** 局部复位骨骼集合计算、姿态镜像（含 3 段柔弯过渡骨）与锁定保护关键帧提交。 */
import {
  isVirtualDistalTipName,
  quatFromEuler,
  type AnimationClip,
  type BoneChannel,
  type BoneTrack,
  type EulerOrder,
  type EvaluatedBonePose,
  type InterpolationMode,
  type Keyframe,
  type RigBoneRole,
  type RigPhysicsMeta,
  type SceneDocument,
  type Vec3
} from '@workbench/mc-model-anim-engine'
import type { AnimPoseIkInput } from '../../../../shared/dto/studio-editor'

const UPPER_ROLES = new Set<RigBoneRole>([
  'spine',
  'chest',
  'head',
  'arm_l',
  'forearm_l',
  'hand_l',
  'arm_r',
  'forearm_r',
  'hand_r'
])
const LOWER_ROLES = new Set<RigBoneRole>([
  'pelvis',
  'thigh_l',
  'shin_l',
  'foot_l',
  'thigh_r',
  'shin_r',
  'foot_r'
])
const LIMB_ROLES = new Set<RigBoneRole>([
  'arm_l',
  'forearm_l',
  'hand_l',
  'arm_r',
  'forearm_r',
  'hand_r',
  'thigh_l',
  'shin_l',
  'foot_l',
  'thigh_r',
  'shin_r',
  'foot_r'
])

const STATIC_MIRROR_PAIRS: readonly (readonly [string, string])[] = [
  ['arm_l', 'arm_r'],
  ['elbow_l', 'elbow_r'],
  ['forearm_l', 'forearm_r'],
  ['hand_l', 'hand_r'],
  ['thigh_l', 'thigh_r'],
  ['knee_l', 'knee_r'],
  ['shin_l', 'shin_r'],
  ['foot_l', 'foot_r'],
  ['leftArm', 'rightArm'],
  ['leftElbow', 'rightElbow'],
  ['leftForearm', 'rightForearm'],
  ['leftHand', 'rightHand'],
  ['leftLeg', 'rightLeg'],
  ['leftKnee', 'rightKnee'],
  ['leftShin', 'rightShin'],
  ['leftFoot', 'rightFoot']
]

const round4 = (n: number): number => (Object.is(n, -0) ? 0 : Number(n.toFixed(4)))
const roundVec3 = (v: Vec3): Vec3 => [round4(v[0]), round4(v[1]), round4(v[2])]

interface ResetScopeLookup {
  readonly armFlex: ReadonlySet<string>
  readonly legFlex: ReadonlySet<string>
  readonly spine: ReadonlySet<string>
}

function buildResetScopeLookup(meta: RigPhysicsMeta): ResetScopeLookup {
  const armFlex = new Set<string>()
  const legFlex = new Set<string>()
  for (const ch of meta.ikChains) {
    if (!ch.flexSplitBone) continue
    const upRole = meta.boneRoles[ch.bones[0] ?? '']
    const isArm = ch.id.includes('arm') || upRole === 'arm_l' || upRole === 'arm_r'
    ;(isArm ? armFlex : legFlex).add(ch.flexSplitBone.toLowerCase())
  }
  const spine = new Set((meta.spineChain ?? []).map((n) => n.toLowerCase()))
  return { armFlex, legFlex, spine }
}

function matchesCustomResetScope(
  lower: string,
  scope: NonNullable<AnimPoseIkInput['resetLocal']>,
  lookup: ResetScopeLookup
): boolean {
  if (lookup.armFlex.has(lower)) return scope === 'upper_body' || scope === 'limbs'
  if (lookup.legFlex.has(lower)) return scope === 'lower_body' || scope === 'limbs'
  if (lookup.spine.has(lower)) return scope === 'upper_body'
  if (scope === 'upper_body') {
    return /head|body|chest|spine|waist|torso_?mid|torso_?upper|arm|elbow|hand/.test(lower)
  }
  return scope === 'lower_body'
    ? /pelvis|leg|thigh|knee|shin|foot/.test(lower)
    : /arm|elbow|hand|leg|thigh|knee|shin|foot/.test(lower)
}

function matchesResetScope(
  boneName: string,
  role: RigBoneRole | undefined,
  opts: {
    readonly scope: NonNullable<AnimPoseIkInput['resetLocal']>
    readonly lookup: ResetScopeLookup
  }
): boolean {
  if (opts.scope === 'all') return true
  if (role && role !== 'custom') {
    return opts.scope === 'upper_body'
      ? UPPER_ROLES.has(role)
      : opts.scope === 'lower_body'
        ? LOWER_ROLES.has(role)
        : LIMB_ROLES.has(role)
  }
  return matchesCustomResetScope(boneName.toLowerCase(), opts.scope, opts.lookup)
}

/** 收集指定局部复位范围内应归零的骨骼集合（涵盖 3 段柔弯过渡骨与多段脊柱）。 */
export function collectResetBones(
  doc: SceneDocument,
  meta: RigPhysicsMeta,
  scope: NonNullable<AnimPoseIkInput['resetLocal']>
): Set<string> {
  const out = new Set<string>()
  const lookup = buildResetScopeLookup(meta)
  for (const node of Object.values(doc.nodes)) {
    if (
      node.kind === 'group' &&
      matchesResetScope(node.name, meta.boneRoles[node.name], { scope, lookup })
    ) {
      out.add(node.name)
    }
  }
  return out
}

/** 按时刻原位覆盖或插入单条通道关键帧并保持时间升序。 */
export function upsertClipKeyframe(
  clip: AnimationClip,
  entry: {
    readonly boneName: string
    readonly channel: BoneChannel
    readonly timeSec: number
    readonly value: Vec3
    readonly interpolation: InterpolationMode
  }
): AnimationClip {
  const lower = entry.boneName.toLowerCase()
  const idx = clip.tracks.findIndex(
    (t) => t.boneName.toLowerCase() === lower && t.channel === entry.channel
  )
  const existing = idx >= 0 ? clip.tracks[idx] : undefined
  const kfs = [...(existing?.keyframes ?? [])]
  const kf: Keyframe = {
    id: `kf_ik_${entry.boneName}_${entry.channel}_${Math.round(entry.timeSec * 1000)}`,
    time: round4(entry.timeSec),
    interpolation: entry.interpolation,
    uniform: false,
    dataPoints: [{ pre: roundVec3(entry.value) }]
  }
  const atIdx = kfs.findIndex((item) => Math.abs(item.time - entry.timeSec) <= 1e-4)
  if (atIdx >= 0) kfs[atIdx] = kf
  else kfs.push(kf)
  kfs.sort((a, b) => a.time - b.time)
  const nextTrack: BoneTrack = existing
    ? { ...existing, keyframes: kfs }
    : { boneName: entry.boneName, channel: entry.channel, keyframes: kfs }
  const nextTracks = [...clip.tracks]
  if (idx >= 0) nextTracks[idx] = nextTrack
  else nextTracks.push(nextTrack)
  return { ...clip, tracks: nextTracks }
}

function flipPoseForMirror(
  p: EvaluatedBonePose | undefined,
  order: EulerOrder
): EvaluatedBonePose | undefined {
  if (!p) return undefined
  const pos: Vec3 | undefined = p.position
    ? [-p.position[0], p.position[1], p.position[2]]
    : undefined
  const rotDeg: Vec3 | undefined = p.rotationDeg
    ? [p.rotationDeg[0], -p.rotationDeg[1], -p.rotationDeg[2]]
    : undefined
  return {
    ...(pos ? { position: pos } : {}),
    ...(rotDeg ? { rotationDeg: rotDeg, rotationQuat: quatFromEuler(rotDeg, order) } : {}),
    ...(p.scale ? { scale: p.scale } : {})
  }
}

function collectMirrorPairs(rigMeta?: RigPhysicsMeta): readonly (readonly [string, string])[] {
  const seen = new Set<string>()
  const out: [string, string][] = []
  const addPair = (l?: string, r?: string): void => {
    if (!l || !r || isVirtualDistalTipName(l) || isVirtualDistalTipName(r)) return
    const key = `${l.toLowerCase()}|${r.toLowerCase()}`
    if (l.toLowerCase() === r.toLowerCase() || seen.has(key)) return
    seen.add(key)
    out.push([l, r])
  }
  for (const [l, r] of STATIC_MIRROR_PAIRS) addPair(l, r)
  if (!rigMeta) return out
  const byId = new Map(rigMeta.ikChains.map((c) => [c.id, c]))
  for (const [lId, rId] of [
    ['left_arm', 'right_arm'],
    ['left_leg', 'right_leg']
  ] as const) {
    const lc = byId.get(lId)
    const rc = byId.get(rId)
    if (!lc || !rc) continue
    const n = Math.min(lc.bones.length, rc.bones.length)
    for (let i = 0; i < n; i++) addPair(lc.bones[i], rc.bones[i])
    addPair(lc.flexSplitBone, rc.flexSplitBone)
    addPair(lc.effector, rc.effector)
  }
  return out
}

function setOrDeleteMirroredPose(opts: {
  readonly poses: Map<string, EvaluatedBonePose>
  readonly targetKey: string
  readonly srcPose: EvaluatedBonePose | undefined
  readonly order: EulerOrder
  readonly lockedSet?: ReadonlySet<string>
  readonly touched: Set<string>
}): void {
  if (opts.lockedSet?.has(opts.targetKey.toLowerCase())) return
  const flipped = opts.srcPose ? flipPoseForMirror(opts.srcPose, opts.order) : undefined
  if (flipped) {
    opts.poses.set(opts.targetKey, flipped)
    opts.touched.add(opts.targetKey)
  } else {
    opts.poses.delete(opts.targetKey)
  }
}

/** 左右镜像已求解姿态（支持静态配对与 ikChains 含 flexSplitBone 动态配对，跳过锁定骨）。 */
export function mirrorSolvedPoses(
  poses: Map<string, EvaluatedBonePose>,
  mode: NonNullable<AnimPoseIkInput['mirror']>,
  opts:
    | EulerOrder
    | {
        readonly order: EulerOrder
        readonly rigMeta?: RigPhysicsMeta
        readonly lockedSet?: ReadonlySet<string>
      }
): Set<string> {
  const order = typeof opts === 'string' ? opts : opts.order
  const rigMeta = typeof opts === 'string' ? undefined : opts.rigMeta
  const lockedSet = typeof opts === 'string' ? undefined : opts.lockedSet
  const touched = new Set<string>()
  for (const [lName, rName] of collectMirrorPairs(rigMeta)) {
    const lKey = [...poses.keys()].find((k) => k.toLowerCase() === lName.toLowerCase()) ?? lName
    const rKey = [...poses.keys()].find((k) => k.toLowerCase() === rName.toLowerCase()) ?? rName
    const [lp, rp] = [poses.get(lKey), poses.get(rKey)]
    if (mode === 'left_to_right' && lp) {
      setOrDeleteMirroredPose({ poses, targetKey: rKey, srcPose: lp, order, lockedSet, touched })
    } else if (mode === 'right_to_left' && rp) {
      setOrDeleteMirroredPose({ poses, targetKey: lKey, srcPose: rp, order, lockedSet, touched })
    } else if (mode === 'swap') {
      setOrDeleteMirroredPose({ poses, targetKey: lKey, srcPose: rp, order, lockedSet, touched })
      setOrDeleteMirroredPose({ poses, targetKey: rKey, srcPose: lp, order, lockedSet, touched })
    }
  }
  return touched
}

function commitSingleBonePose(
  clip: AnimationClip,
  entry: {
    readonly boneName: string
    readonly pose: EvaluatedBonePose
    readonly ch?: { readonly position?: boolean; readonly rotation?: boolean }
    readonly timeSec: number
    readonly interpolation: InterpolationMode
  }
): AnimationClip {
  let nextClip = clip
  if (entry.pose.position && (!entry.ch || entry.ch.position)) {
    nextClip = upsertClipKeyframe(nextClip, {
      boneName: entry.boneName,
      channel: 'position',
      timeSec: entry.timeSec,
      value: entry.pose.position,
      interpolation: entry.interpolation
    })
  }
  if (entry.pose.rotationDeg && (!entry.ch || entry.ch.rotation)) {
    nextClip = upsertClipKeyframe(nextClip, {
      boneName: entry.boneName,
      channel: 'rotation',
      timeSec: entry.timeSec,
      value: entry.pose.rotationDeg,
      interpolation: entry.interpolation
    })
  }
  return nextClip
}

/** 将已求解的局部姿态变更写入剪辑轨道，硬拦截所有锁定骨骼。 */
export function commitSolvedPoses(
  clip: AnimationClip,
  poses: ReadonlyMap<string, EvaluatedBonePose>,
  opts: {
    readonly commitAll: boolean
    readonly solvedBones: ReadonlySet<string>
    readonly changedChannels?: ReadonlyMap<
      string,
      { readonly position?: boolean; readonly rotation?: boolean }
    >
    readonly lockedSet?: ReadonlySet<string>
    readonly timeSec: number
    readonly interpolation: InterpolationMode
  }
): AnimationClip {
  let nextClip = clip
  for (const [boneName, pose] of poses.entries()) {
    if (opts.lockedSet?.has(boneName.toLowerCase())) continue
    if (!opts.commitAll && !opts.solvedBones.has(boneName)) continue
    nextClip = commitSingleBonePose(nextClip, {
      boneName,
      pose,
      ch: opts.changedChannels?.get(boneName),
      timeSec: opts.timeSec,
      interpolation: opts.interpolation
    })
  }
  return { ...nextClip, length: Math.max(nextClip.length, opts.timeSec) }
}
