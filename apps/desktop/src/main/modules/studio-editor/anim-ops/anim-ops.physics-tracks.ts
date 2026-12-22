/** 程序化物理轨道合并、次级弹簧链、区间 IK 附着、Transform 空间切换与解析抛物线瞄准烘焙。 */
import {
  bakeBoneTransformSpaceRange,
  bakeSecondaryChainToClip,
  convertWorldSamplesToLocalDelta,
  eulerFromQuat,
  getFormatProfile,
  quatFromEuler,
  quatMultiply,
  quatNormalize,
  solveParabolicArcFromApex,
  solveParabolicArcFromTarget,
  switchBoneTransformSpace,
  unbakeSamplesToBoneTracks,
  vec3Sub,
  type AnimationClip,
  type BoneGroupNode,
  type BoneTrack,
  type EulerOrder,
  type PhysicsStepSample,
  type RigSecondarySpringChain,
  type RigSidecarDocument,
  type SceneDocument,
  type StanceBasePoseConfig,
  type Vec3,
  type Vec4
} from '@workbench/mc-model-anim-engine'
import { collectSpringChainBoneNames } from '@workbench/mc-model-anim-engine/physics'
import type { AnimSimulatePhysicsInput } from '../../../../shared/dto/studio-editor'
import type { ResolvedModelAnimContext } from '../model-anim'

export interface SimModeResult {
  readonly nextClip: AnimationClip
  readonly apexTimeSec: number | null
  readonly apexPos: Vec3 | null
  readonly bounceTimestampsSec: readonly number[]
  readonly keyframeCount: number
  readonly endTimeSec: number
  readonly effectiveLockedBones?: readonly string[]
}

function resolveTrackQuatFlag(
  channel: BoneTrack['channel'],
  forceEulerRot: boolean | undefined,
  existing: BoneTrack | undefined
): { readonly quaternionInterpolation?: boolean } {
  if (channel === 'rotation' && forceEulerRot === true) {
    return { quaternionInterpolation: false }
  }
  return existing?.quaternionInterpolation !== undefined
    ? { quaternionInterpolation: existing.quaternionInterpolation }
    : {}
}

function mergeTrackChannelRange(
  clip: AnimationClip,
  opts: {
    readonly track: BoneTrack
    readonly startTimeSec: number
    readonly endTimeSec: number
    readonly forceEulerRot?: boolean
  }
): BoneTrack[] {
  const lower = opts.track.boneName.toLowerCase()
  const idx = clip.tracks.findIndex(
    (t) => t.boneName.toLowerCase() === lower && t.channel === opts.track.channel
  )
  const existing = idx >= 0 ? clip.tracks[idx] : undefined
  const kept = (existing?.keyframes ?? []).filter(
    (k) => k.time < opts.startTimeSec - 1e-4 || k.time > opts.endTimeSec + 1e-4
  )
  const merged = [...kept, ...opts.track.keyframes].sort((a, b) => a.time - b.time)
  const tracks = [...clip.tracks]
  if (merged.length === 0) return idx >= 0 ? tracks.filter((_, i) => i !== idx) : tracks
  const quatFlag = resolveTrackQuatFlag(opts.track.channel, opts.forceEulerRot, existing)
  const nextTrack: BoneTrack = {
    boneName: existing?.boneName ?? opts.track.boneName,
    channel: opts.track.channel,
    ...quatFlag,
    keyframes: merged
  }
  if (idx >= 0) tracks[idx] = nextTrack
  else tracks.push(nextTrack)
  return tracks
}

export function mergePhysicsTracks(
  clip: AnimationClip,
  tracks: readonly [BoneTrack, BoneTrack],
  range: {
    readonly startTimeSec: number
    readonly endTimeSec: number
    readonly forceEulerRot?: boolean
  }
): AnimationClip {
  const [posTrack, rotTrack] = tracks
  const withPos = { ...clip, tracks: mergeTrackChannelRange(clip, { track: posTrack, ...range }) }
  return {
    ...withPos,
    length: Math.max(clip.length, range.endTimeSec),
    tracks: mergeTrackChannelRange(withPos, { track: rotTrack, ...range })
  }
}

function findGroupNode(doc: SceneDocument, name: string): BoneGroupNode | undefined {
  const lower = name.toLowerCase()
  return Object.values(doc.nodes).find(
    (n): n is BoneGroupNode => n.kind === 'group' && n.name.toLowerCase() === lower
  )
}

const DEFAULT_SPRING_PARAMS = {
  stiffness: 0.45,
  damping: 0.35,
  mass: 1,
  gravityScale: 1,
  windVec: [0, 0, 0] as Vec3,
  dragFactor: 0.2,
  maxAngleDeg: 45,
  maxDepth: 1,
  additive: true
}

function resolveSpringBoneNames(
  doc: SceneDocument,
  existing: RigSecondarySpringChain | undefined,
  opts: {
    readonly rootName: string
    readonly maxDepth?: number
    readonly excludeBones?: readonly string[]
  }
): readonly string[] {
  const effectiveDepth = opts.maxDepth ?? existing?.maxDepth
  if (existing && effectiveDepth === undefined) {
    if (!opts.excludeBones || opts.excludeBones.length === 0) return existing.boneNames
    const excludeLower = new Set(opts.excludeBones.map((n) => n.toLowerCase()))
    return existing.boneNames.filter((n) => !excludeLower.has(n.toLowerCase()))
  }
  const root = findGroupNode(doc, opts.rootName)
  if (!root) return opts.rootName ? [opts.rootName] : []
  return collectSpringChainBoneNames(doc, root, {
    maxDepth: effectiveDepth ?? 1,
    excludeBones: opts.excludeBones
  })
}

function mergeSpringPhysicsParams(base: RigSecondarySpringChain, input: AnimSimulatePhysicsInput) {
  return {
    stiffness: input.stiffness ?? base.stiffness,
    damping: input.damping ?? base.damping,
    mass: input.mass ?? base.mass ?? 1,
    gravityScale: input.gravityScale ?? base.gravityScale,
    windVec: input.windVec
      ? ([input.windVec[0], input.windVec[1], input.windVec[2]] as Vec3)
      : base.windVec,
    dragFactor: input.dragFactor ?? base.dragFactor,
    maxAngleDeg: input.maxAngleDeg ?? base.maxAngleDeg
  }
}

function resolveSpringChain(
  sidecar: RigSidecarDocument,
  doc: SceneDocument,
  input: AnimSimulatePhysicsInput
): RigSecondarySpringChain {
  const boneName = input.boneName ?? ''
  const lower = boneName.toLowerCase()
  const existing = sidecar.rigMeta.secondaryChains?.find(
    (c) =>
      (input.springChainId && c.id === input.springChainId) ||
      c.rootBoneName.toLowerCase() === lower
  )
  const base: RigSecondarySpringChain = existing ?? {
    ...DEFAULT_SPRING_PARAMS,
    id: `spr_${boneName}`,
    rootBoneName: boneName,
    boneNames: []
  }
  const rootName = boneName || base.rootBoneName
  const excludeBones = input.excludeBones ?? base.excludeBones
  return {
    id: input.springChainId ?? base.id,
    rootBoneName: rootName,
    boneNames: resolveSpringBoneNames(doc, existing, {
      rootName,
      maxDepth: input.maxDepth,
      excludeBones
    }),
    ...mergeSpringPhysicsParams(base, input),
    maxDepth: input.maxDepth ?? base.maxDepth ?? 1,
    ...(excludeBones ? { excludeBones } : {}),
    additive: input.additive ?? base.additive ?? true
  }
}

function runSecondarySpringMode(opts: {
  readonly v: ResolvedModelAnimContext
  readonly clip: AnimationClip
  readonly input: AnimSimulatePhysicsInput
  readonly startTime: number
  readonly endTime: number
}): SimModeResult {
  const { v, clip, input, startTime, endTime } = opts
  const chain = resolveSpringChain(v.sidecar, v.doc, input)
  const additive = chain.additive !== false
  const hasRange = input.startTimeSec !== undefined || input.endTimeSec !== undefined
  const nextClip = bakeSecondaryChainToClip({
    doc: v.doc,
    clip,
    chain,
    fps: input.sampleFps ?? 30,
    rotToleranceDeg: input.rotToleranceDeg,
    stanceBasePose: v.sidecar.stanceBasePose,
    ignoreChainRotationTracks: !additive,
    ...(hasRange ? { startTimeSec: startTime, endTimeSec: endTime } : {})
  })
  return {
    nextClip,
    apexTimeSec: null,
    apexPos: null,
    bounceTimestampsSec: [],
    keyframeCount: nextClip.tracks.reduce((s, t) => s + t.keyframes.length, 0),
    endTimeSec: endTime
  }
}

export function runSecondaryOrSpaceSwitch(
  v: ResolvedModelAnimContext,
  clip: AnimationClip,
  input: AnimSimulatePhysicsInput
): SimModeResult {
  const startTime = input.startTimeSec ?? 0
  const endTime = input.endTimeSec ?? Math.max(startTime + 1, clip.length)
  if (input.mode === 'secondary_spring') {
    return runSecondarySpringMode({ v, clip, input, startTime, endTime })
  }
  const boneName = input.boneName ?? ''
  const order = getFormatProfile(v.doc.formatId).eulerOrder
  const refBone = input.spaceTarget === 'bone' ? input.spaceReferenceBone : undefined
  const ovSpace = refBone ? { kind: 'parent_override' as const, parentBoneName: refBone } : null
  const rel = ovSpace
    ? switchBoneTransformSpace({
        doc: v.doc,
        clip,
        boneName,
        time: startTime,
        fromSpace: 'local',
        toSpace: ovSpace,
        eulerOrder: order
      })
    : null
  const bakedClip = bakeBoneTransformSpaceRange({
    doc: v.doc,
    clip,
    boneName,
    startTime,
    endTime,
    fromSpace: ovSpace ?? 'local',
    toSpace: 'local',
    ...(rel
      ? {
          basePoses: new Map([[boneName, { position: rel.position, rotationDeg: rel.rotationDeg }]])
        }
      : {}),
    referenceTime: !refBone && input.spaceTarget === 'world' ? startTime : undefined,
    eulerOrder: order
  })
  const nextClip = { ...bakedClip, length: Math.max(bakedClip.length, endTime) }
  return {
    nextClip,
    apexTimeSec: null,
    apexPos: null,
    bounceTimestampsSec: [],
    keyframeCount: nextClip.tracks.reduce((s, t) => s + t.keyframes.length, 0),
    endTimeSec: endTime
  }
}

function solveApexArc(input: AnimSimulatePhysicsInput, startPos: Vec3, targetPos: Vec3) {
  const gravityY = input.gravityY ?? -157.12
  return input.apexPos
    ? solveParabolicArcFromApex({
        startPos,
        apexPos: [...input.apexPos],
        targetPos,
        gravityY,
        sampleCount: 30
      })
    : solveParabolicArcFromTarget({
        startPos,
        targetPos,
        arcHeightOffset: input.arcHeightOffset ?? 16,
        gravityY,
        sampleCount: 30
      })
}

function resolveStaticCompensation(opts: {
  readonly doc: SceneDocument
  readonly boneName: string
  readonly eulerOrder: EulerOrder
  readonly useQuatFk: boolean
}): { readonly staticRot: Vec3; readonly staticQuat: Vec4 | null } {
  if (opts.useQuatFk) return { staticRot: [0, 0, 0], staticQuat: null }
  const bone = findGroupNode(opts.doc, opts.boneName)
  const staticRot: Vec3 = bone?.rotation ?? [0, 0, 0]
  const hasStatic = Math.abs(staticRot[0]) + Math.abs(staticRot[1]) + Math.abs(staticRot[2]) > 1e-6
  return { staticRot, staticQuat: hasStatic ? quatFromEuler(staticRot, opts.eulerOrder) : null }
}

export function toLocalPhysicsSamples(opts: {
  readonly doc: SceneDocument
  readonly boneName: string
  readonly worldSamples: readonly {
    readonly time: number
    readonly position: Vec3
    readonly rotationQuat: Vec4
  }[]
  readonly clip: AnimationClip
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly eulerOrder: EulerOrder
  readonly useQuatFk: boolean
  readonly launchTimeSec: number
  readonly bounceTimestampsSec?: readonly number[]
}): { readonly samples: PhysicsStepSample[]; readonly usedEulerComp: boolean } {
  const localDeltas = convertWorldSamplesToLocalDelta({
    doc: opts.doc,
    boneName: opts.boneName,
    samples: opts.worldSamples,
    baseClip: opts.clip,
    stanceBasePose: opts.stanceBasePose,
    eulerOrder: opts.eulerOrder,
    launchTimeSec: opts.launchTimeSec
  })
  const { staticRot, staticQuat } = resolveStaticCompensation(opts)
  const bounces = opts.bounceTimestampsSec ?? []
  const samples = localDeltas.map((d) => {
    const deltaQuat = quatFromEuler(d.rotationDeltaDeg, opts.eulerOrder)
    const animQuat = staticQuat
      ? quatFromEuler(
          vec3Sub(
            eulerFromQuat(quatNormalize(quatMultiply(staticQuat, deltaQuat)), opts.eulerOrder),
            staticRot
          ),
          opts.eulerOrder
        )
      : deltaQuat
    return {
      time: d.time,
      position: d.positionDelta,
      quaternion: animQuat,
      linearVel: [0, 0, 0] as Vec3,
      angularVel: [0, 0, 0] as Vec3,
      contactCount: bounces.some((b) => Math.abs(b - d.time) < 0.02) ? 1 : 0,
      sleeping: false
    }
  })
  return { samples, usedEulerComp: staticQuat !== null }
}

export function runAnalyticApexAim(opts: {
  readonly doc: SceneDocument
  readonly clip: AnimationClip
  readonly input: AnimSimulatePhysicsInput
  readonly stanceBasePose?: StanceBasePoseConfig
}): SimModeResult {
  const { doc, clip, input, stanceBasePose } = opts
  const profile = getFormatProfile(doc.formatId)
  const order = profile.eulerOrder
  const useQuatFk = Boolean(stanceBasePose?.enabled || profile.quaternionInterpolation)
  const t0 = input.startTimeSec ?? 0
  const sol = solveApexArc(
    input,
    input.startPos ? [...input.startPos] : [0, 12, 0],
    input.targetPos ? [...input.targetPos] : [0, 0, 24]
  )
  const boneName = input.boneName ?? ''
  const idQuat: Vec4 = [0, 0, 0, 1]
  const { samples, usedEulerComp } = toLocalPhysicsSamples({
    doc,
    boneName,
    worldSamples: sol.previewPoints.map((pt, i) => ({
      time: Number(
        ((sol.flightTimeSec * i) / Math.max(1, sol.previewPoints.length - 1)).toFixed(4)
      ),
      position: pt,
      rotationQuat: idQuat
    })),
    clip,
    stanceBasePose,
    eulerOrder: order,
    useQuatFk,
    launchTimeSec: t0
  })
  const unbaked = unbakeSamplesToBoneTracks({
    samples,
    boneName,
    eulerOrder: order,
    posTolerance: input.posTolerance,
    rotToleranceDeg: input.rotToleranceDeg
  })
  const endTimeSec = Number((t0 + sol.flightTimeSec).toFixed(4))
  return {
    nextClip: mergePhysicsTracks(clip, [unbaked.posTrack, unbaked.rotTrack], {
      startTimeSec: t0,
      endTimeSec,
      forceEulerRot: usedEulerComp
    }),
    apexTimeSec: Number((t0 + sol.timeToApexSec).toFixed(4)),
    apexPos: sol.apexPos,
    bounceTimestampsSec: [],
    keyframeCount: unbaked.keyframeCount,
    endTimeSec
  }
}
