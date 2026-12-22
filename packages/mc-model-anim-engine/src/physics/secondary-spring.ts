/** 次级弹簧骨骼链固定步长求解器（惯性、质量、重力、风场、分支拓扑与躯干防穿模）。 */
import { unwrapEulerPair } from '../animation'
import type {
  AnimationClip,
  EulerOrder,
  Mat4Tuple,
  SceneDocument,
  StanceBasePoseConfig,
  Vec3,
  Vec4
} from '../ir'
import type { RigSecondarySpringChain } from '../ir/rig'
import {
  degToRad,
  eulerFromQuat,
  mat4FromQuat,
  mat4Identity,
  mat4Multiply,
  mat4TransformPoint,
  quatFromEuler,
  quatMultiply,
  quatNormalize,
  quatRotateVec3,
  solveSceneForwardKinematics,
  vec3Add,
  vec3Dot,
  vec3Length,
  vec3Normalize,
  vec3Scale,
  vec3Sub,
  type FkBonePoseInput,
  type FkBoneTransform
} from '../math'
import { getFormatProfile } from '../profile'
import { subtractStanceFromBoneDelta } from '../rig'
import { DEFAULT_MC_GRAVITY_PX_S2 } from './ports'
import {
  collectTorsoColliderBoxes,
  resolveTorsoAntiClipping,
  type TorsoColliderBox
} from './spring-anti-clip'
import {
  buildCombinedPoses,
  buildSpringSampleTimes,
  clampDirectionCone,
  findPoseLower,
  initSpringStates,
  quatFromTwoVectors,
  resolveChainMeta,
  resolveRootParentFrame,
  type MutableSpringState,
  type SpringBoneMeta
} from './spring-pose-sampling'

export interface SecondarySpringBoneSample {
  readonly boneName: string
  readonly rotationDeg: Vec3
  readonly worldPos: Vec3
  readonly worldQuat: Vec4
}

export interface SecondarySpringFrameSample {
  readonly time: number
  readonly bones: readonly SecondarySpringBoneSample[]
}

export interface SecondarySpringSimOptions {
  readonly doc: SceneDocument
  readonly clip: AnimationClip
  readonly chain: RigSecondarySpringChain
  readonly fps?: number
  readonly gravityPxS2?: number
  readonly preRollCycles?: number
  readonly basePoses?: ReadonlyMap<string, FkBonePoseInput>
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly startTimeSec?: number
  readonly endTimeSec?: number
  readonly eulerOrder?: EulerOrder
  readonly ignoreChainRotationTracks?: boolean
}

export interface SecondarySpringSimResult {
  readonly chainId: string
  readonly frames: readonly SecondarySpringFrameSample[]
}

interface ParentFrame {
  readonly mat: Mat4Tuple
  readonly quat: Vec4
  readonly origin: Vec3
}

const REF_BONE_LENGTH_PX = 6
const quatConj = (q: Vec4): Vec4 => [-q[0], -q[1], -q[2], q[3]]
const computeSpringOmega = (s: number): number => Math.min(80, 4 + Math.max(0, s) * 26)

function resolveSpringMass(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw) || raw <= 0) return 1
  return Math.max(0.05, raw)
}

function integrateSpringSubsteps(opts: {
  readonly state: MutableSpringState
  readonly chain: RigSecondarySpringChain
  readonly pivotWorld: Vec3
  readonly restDir: Vec3
  readonly length: number
  readonly gravityPxS2: number
  readonly dt: number
  readonly fkMap: ReadonlyMap<string, FkBoneTransform>
  readonly torsoBoxes: readonly TorsoColliderBox[]
}): void {
  const { state, chain, pivotWorld, restDir, length, dt } = opts
  const targetTip = vec3Add(pivotWorld, vec3Scale(restDir, length))
  const mass = resolveSpringMass(chain.mass)
  const omega = computeSpringOmega(chain.stiffness)
  const omegaEff = mass === 1 ? omega : omega / Math.sqrt(mass)
  const k = mass === 1 ? omega * omega : (omega * omega) / mass
  const c =
    mass === 1
      ? 2 * chain.damping * omega + chain.dragFactor
      : 2 * chain.damping * omegaEff + chain.dragFactor / mass
  const substeps = Math.max(4, Math.ceil((Math.max(omega, omegaEff) * dt) / 0.25))
  const subDt = dt / substeps
  const maxRad = degToRad(Math.max(0.1, chain.maxAngleDeg))
  const accScale = length / REF_BONE_LENGTH_PX
  const windScale = mass === 1 ? accScale : accScale / mass
  const extAcc: Vec3 = [
    chain.windVec[0] * windScale,
    opts.gravityPxS2 * chain.gravityScale * accScale + chain.windVec[1] * windScale,
    chain.windVec[2] * windScale
  ]
  for (let s = 0; s < substeps; s++) {
    const fSpring = vec3Scale(vec3Sub(targetTip, state.tipPos), k)
    const fDamp = vec3Scale(state.tipVel, -c)
    state.tipVel = vec3Add(state.tipVel, vec3Scale(vec3Add(vec3Add(fSpring, fDamp), extAcc), subDt))
    const rawVec = vec3Sub(vec3Add(state.tipPos, vec3Scale(state.tipVel, subDt)), pivotWorld)
    const rawDir = vec3Length(rawVec) > 1e-6 ? vec3Normalize(rawVec) : restDir
    const cone = clampDirectionCone(restDir, rawDir, maxRad)
    const antiClip = resolveTorsoAntiClipping({
      boxes: opts.torsoBoxes,
      fkMap: opts.fkMap,
      pivotWorld,
      tipPos: vec3Add(pivotWorld, vec3Scale(cone.dir, length)),
      tipVel: state.tipVel,
      length
    })
    state.tipPos = antiClip.tipPos
    const finalDirVec = vec3Sub(state.tipPos, pivotWorld)
    const finalDir = vec3Length(finalDirVec) > 1e-6 ? vec3Normalize(finalDirVec) : cone.dir
    // 始终把末梢速度投影到球面切平面，防止重力径向分量跨步蓄积假速度
    const radial = vec3Dot(antiClip.tipVel, finalDir)
    const tangential = vec3Sub(antiClip.tipVel, vec3Scale(finalDir, radial))
    state.tipVel = cone.clamped ? vec3Scale(tangential, 0.5) : tangential
  }
}

interface SpringStepInput {
  readonly meta: SpringBoneMeta
  readonly state: MutableSpringState
  readonly chain: RigSecondarySpringChain
  readonly parentFrame: ParentFrame
  readonly animPose: FkBonePoseInput | undefined
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly order: EulerOrder
  readonly gravityPxS2: number
  readonly dt: number
  readonly fkMap: ReadonlyMap<string, FkBoneTransform>
  readonly torsoBoxes: readonly TorsoColliderBox[]
}

function resolveRestLocalQuat(
  nodeRot: Vec3,
  animPose: FkBonePoseInput | undefined,
  order: EulerOrder
): { readonly nodeQuat: Vec4; readonly restLocalQuat: Vec4 } {
  const nodeQuat = quatFromEuler(nodeRot, order)
  const animQuat =
    animPose?.rotationQuat ??
    (animPose?.rotationDeg ? quatFromEuler(animPose.rotationDeg, order) : null)
  const restLocalQuat = animQuat ? quatNormalize(quatMultiply(nodeQuat, animQuat)) : nodeQuat
  return { nodeQuat, restLocalQuat }
}

function stepSingleSpringBone(opts: SpringStepInput) {
  const { meta, state, order, parentFrame } = opts
  const localPos = vec3Add(
    vec3Sub(meta.node.origin, parentFrame.origin),
    opts.animPose?.position ?? [0, 0, 0]
  )
  const pivotWorld = mat4TransformPoint(parentFrame.mat, localPos)
  const { nodeQuat, restLocalQuat } = resolveRestLocalQuat(meta.node.rotation, opts.animPose, order)
  const restWorldQuat = quatNormalize(quatMultiply(parentFrame.quat, restLocalQuat))
  const restDir = vec3Normalize(quatRotateVec3(restWorldQuat, meta.localAxis))
  integrateSpringSubsteps({
    state,
    chain: opts.chain,
    pivotWorld,
    restDir,
    length: meta.length,
    gravityPxS2: opts.gravityPxS2,
    dt: opts.dt,
    fkMap: opts.fkMap,
    torsoBoxes: opts.torsoBoxes
  })
  const finalDir = vec3Normalize(vec3Sub(state.tipPos, pivotWorld))
  const simWorldQuat = quatNormalize(
    quatMultiply(quatFromTwoVectors(restDir, finalDir), restWorldQuat)
  )
  const simLocalQuat = quatNormalize(quatMultiply(quatConj(parentFrame.quat), simWorldQuat))
  const relQuat = quatNormalize(quatMultiply(quatConj(nodeQuat), simLocalQuat))
  const stripped = opts.stanceBasePose?.enabled
    ? subtractStanceFromBoneDelta(
        meta.node.name,
        { rotationQuat: relQuat, eulerOrder: order },
        opts.stanceBasePose
      )
    : null
  const rawDeg = stripped?.rotationDeg ?? eulerFromQuat(relQuat, order)
  const rotationDeg: Vec3 = state.prevDeg ? unwrapEulerPair(state.prevDeg, rawDeg, order) : rawDeg
  state.prevDeg = rotationDeg
  return {
    sample: {
      boneName: meta.node.name,
      rotationDeg,
      worldPos: pivotWorld,
      worldQuat: simWorldQuat
    },
    nextFrame: {
      mat: mat4Multiply(parentFrame.mat, mat4FromQuat(simLocalQuat, localPos, [1, 1, 1])),
      quat: simWorldQuat,
      origin: meta.node.origin
    }
  }
}

function resolveBoneParentFrame(opts: {
  readonly doc: SceneDocument
  readonly fkMap: ReadonlyMap<string, FkBoneTransform>
  readonly simulatedFrames: ReadonlyMap<string, ParentFrame>
  readonly meta: SpringBoneMeta
  readonly fallbackName: string
}): ParentFrame {
  const { doc, fkMap, simulatedFrames, meta } = opts
  const parentId = meta.node.parentId
  if (!parentId) return { mat: mat4Identity(), quat: [0, 0, 0, 1], origin: [0, 0, 0] }
  const simParent = simulatedFrames.get(parentId)
  if (simParent) return simParent
  const parentNode = doc.nodes[parentId]
  const fk = fkMap.get(parentId)
  if (fk && parentNode?.kind === 'group') {
    return { mat: fk.worldMat, quat: fk.worldQuat, origin: parentNode.origin }
  }
  return resolveRootParentFrame(doc, fkMap, {
    firstNode: meta.node,
    fallbackName: opts.fallbackName
  })
}

function stepChainFrame(opts: {
  readonly doc: SceneDocument
  readonly clip: AnimationClip
  readonly chain: RigSecondarySpringChain
  readonly metas: readonly SpringBoneMeta[]
  readonly states: readonly MutableSpringState[]
  readonly torsoBoxes: readonly TorsoColliderBox[]
  readonly t: number
  readonly dt: number
  readonly gravityPxS2: number
  readonly order: EulerOrder
  readonly basePoses?: ReadonlyMap<string, FkBonePoseInput>
  readonly stanceBasePose?: StanceBasePoseConfig
}): SecondarySpringFrameSample {
  const poses = buildCombinedPoses(opts)
  const fkMap = solveSceneForwardKinematics(opts.doc, { poses, eulerOrder: opts.order })
  const simulatedFrames = new Map<string, ParentFrame>()
  const bones: SecondarySpringBoneSample[] = []
  for (let i = 0; i < opts.metas.length; i++) {
    const [meta, state] = [opts.metas[i], opts.states[i]]
    if (!meta || !state) continue
    const parentFrame = resolveBoneParentFrame({
      doc: opts.doc,
      fkMap,
      simulatedFrames,
      meta,
      fallbackName: opts.chain.rootBoneName
    })
    const step = stepSingleSpringBone({
      meta,
      state,
      chain: opts.chain,
      parentFrame,
      animPose: findPoseLower(poses, meta.node.name),
      stanceBasePose: opts.stanceBasePose,
      order: opts.order,
      gravityPxS2: opts.gravityPxS2,
      dt: opts.dt,
      fkMap,
      torsoBoxes: opts.torsoBoxes
    })
    bones.push(step.sample)
    simulatedFrames.set(meta.node.id, step.nextFrame)
  }
  return { time: opts.t, bones }
}

function stripChainRotationTracks(
  clip: AnimationClip,
  chain: RigSecondarySpringChain
): AnimationClip {
  const namesLower = new Set(chain.boneNames.map((n) => n.toLowerCase()))
  const tracks = clip.tracks.filter(
    (tr) => !(tr.channel === 'rotation' && namesLower.has(tr.boneName.toLowerCase()))
  )
  return tracks.length === clip.tracks.length ? clip : { ...clip, tracks }
}

function resolveSimWindow(opts: SecondarySpringSimOptions, dt: number) {
  const hasRange = opts.startTimeSec !== undefined || opts.endTimeSec !== undefined
  const rangeStart = hasRange ? Math.max(0, opts.startTimeSec ?? 0) : 0
  const defaultEnd = Math.max(rangeStart + dt, opts.clip.length)
  const rangeEnd = hasRange ? Math.max(rangeStart, opts.endTimeSec ?? defaultEnd) : defaultEnd
  const duration = Math.max(dt, rangeEnd - rangeStart)
  const isFullClip = !hasRange || (rangeStart <= 1e-6 && rangeEnd >= opts.clip.length - 1e-4)
  const preRoll = opts.preRollCycles ?? (isFullClip && opts.clip.loop === 'loop' ? 1 : 0)
  return { rangeStart, rangeEnd, duration, preRoll }
}

function runSpringSimLoop(
  opts: SecondarySpringSimOptions & {
    readonly metas: readonly SpringBoneMeta[]
    readonly states: readonly MutableSpringState[]
    readonly order: EulerOrder
    readonly fps: number
    readonly rangeStart: number
    readonly rangeEnd: number
    readonly duration: number
    readonly preRoll: number
    readonly includeChainKeyframes: boolean
  }
): SecondarySpringFrameSample[] {
  const dt = 1 / opts.fps
  const stepCount = Math.max(1, Math.round(opts.duration * opts.fps))
  const baseStep = {
    ...opts,
    gravityPxS2: opts.gravityPxS2 ?? DEFAULT_MC_GRAVITY_PX_S2,
    torsoBoxes: collectTorsoColliderBoxes(opts.doc, opts.chain),
    dt
  }
  for (let p = 0; p < opts.preRoll; p++) {
    for (let i = 0; i < stepCount; i++) {
      stepChainFrame({ ...baseStep, t: opts.rangeStart + (i * opts.duration) / stepCount })
    }
  }
  for (const st of opts.states) st.prevDeg = null
  const sampleTimes = buildSpringSampleTimes({ ...opts, stepCount })
  const frames: SecondarySpringFrameSample[] = []
  let prevT = sampleTimes[0] ?? opts.rangeStart
  for (let i = 0; i < sampleTimes.length; i++) {
    const t = sampleTimes[i] as number
    frames.push(stepChainFrame({ ...baseStep, t, dt: i === 0 ? dt : Math.max(1e-5, t - prevT) }))
    prevT = t
  }
  return frames
}

/** 运行确定性固定步长次级弹簧链物理模拟，输出逐帧骨骼局部旋转与世界位姿。 */
export function simulateSecondarySpringChain(
  opts: SecondarySpringSimOptions
): SecondarySpringSimResult {
  const order = opts.eulerOrder ?? getFormatProfile(opts.doc.formatId).eulerOrder
  const metas = resolveChainMeta(opts.doc, opts.chain)
  if (metas.length === 0) return { chainId: opts.chain.id, frames: [] }
  const preserveTrack = opts.ignoreChainRotationTracks === false
  const clip = preserveTrack ? opts.clip : stripChainRotationTracks(opts.clip, opts.chain)
  const fps = Math.max(10, opts.fps ?? 60)
  const win = resolveSimWindow({ ...opts, clip }, 1 / fps)
  const initPoses = buildCombinedPoses({ ...opts, clip, t: win.rangeStart, order })
  const states = initSpringStates(
    metas,
    solveSceneForwardKinematics(opts.doc, { poses: initPoses, eulerOrder: order })
  )
  return {
    chainId: opts.chain.id,
    frames: runSpringSimLoop({
      ...opts,
      clip,
      metas,
      states,
      order,
      fps,
      ...win,
      includeChainKeyframes: preserveTrack
    })
  }
}
