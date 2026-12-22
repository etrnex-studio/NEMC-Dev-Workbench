/** 批量末端轨迹 FBIK 重求解用例：单次工作区复用、初态隔离、欧拉连续解缠与可选 RDP 抽稀。 */
import {
  encodeBedrockAnimation,
  getFormatProfile,
  type AnimationClip,
  type InterpolationMode,
  type RigPhysicsMeta,
  type SceneDocument,
  type StanceBasePoseConfig
} from '@workbench/mc-model-anim-engine'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  AnimPoseIkBatchFrame,
  AnimPoseIkBatchInput,
  AnimPoseIkBatchResult
} from '../../../../shared/dto/studio-editor'
import { resolveModelAnimContext, writeAnimEditResult } from '../model-anim'
import type { EditorRuntimeContext, EditorSession } from '../sessions'
import {
  createReusableFbikRunner,
  solvePoseFrameWithRunner,
  type PoseFrameInput
} from './anim-ops.pose'
import {
  appendChannelSample,
  buildDecimateBuckets,
  commitBatchBucketsToClip,
  type BatchFrameSnapshot,
  type ChangedChannelKey,
  type ChannelSampleBucket
} from './anim-ops.pose-batch-decimate'

export interface SolvePoseIkBatchOutput {
  readonly clip: AnimationClip
  readonly frameCount: number
  readonly timeRangeSec: readonly [number, number]
  readonly solvedBones: readonly string[]
  readonly effectiveLockedBones: readonly string[]
  readonly clampingWarnings: readonly string[]
  readonly decimated: boolean
}

function buildBatchFrameInput(
  frame: AnimPoseIkBatchFrame,
  input: AnimPoseIkBatchInput
): PoseFrameInput {
  return {
    pelvis: frame.pelvis,
    chest: frame.chest,
    head: frame.head,
    limbs: frame.limbs,
    groundFeet: frame.groundFeet ?? input.groundFeet,
    lockTorso: frame.lockTorso ?? input.lockTorso,
    lockedBones: frame.lockedBones,
    mirror: frame.mirror,
    resetLocal: frame.resetLocal,
    interpolation: frame.interpolation ?? input.interpolation ?? 'linear'
  }
}

function recordChangedKey(
  changedKeys: Map<string, ChangedChannelKey>,
  boneName: string,
  channel: 'position' | 'rotation'
): void {
  const key = `${boneName.toLowerCase()}|${channel}`
  if (!changedKeys.has(key)) changedKeys.set(key, { boneName, channel })
}

function recordChannelIfChanged(opts: {
  readonly boneName: string
  readonly channel: 'position' | 'rotation'
  readonly value: readonly [number, number, number] | undefined
  readonly timeSec: number
  readonly interpolation: InterpolationMode
  readonly decimate: boolean
  readonly buckets: Map<string, ChannelSampleBucket>
  readonly changedKeys: Map<string, ChangedChannelKey>
}): void {
  if (!opts.value) return
  recordChangedKey(opts.changedKeys, opts.boneName, opts.channel)
  if (!opts.decimate) {
    appendChannelSample(opts.buckets, {
      boneName: opts.boneName,
      channel: opts.channel,
      timeSec: opts.timeSec,
      value: opts.value,
      interpolation: opts.interpolation
    })
  }
}

function recordFrameSolvedChannels(
  res: ReturnType<typeof solvePoseFrameWithRunner>,
  opts: {
    readonly timeSec: number
    readonly interpolation: InterpolationMode
    readonly decimate: boolean
    readonly buckets: Map<string, ChannelSampleBucket>
    readonly changedKeys: Map<string, ChangedChannelKey>
    readonly snapshots: BatchFrameSnapshot[]
    readonly solvedBones: Set<string>
    readonly clampingWarnings: string[]
  }
): void {
  for (const w of res.clampingWarnings) opts.clampingWarnings.push(w)
  for (const b of res.solvedBones) opts.solvedBones.add(b)
  if (opts.decimate) {
    opts.snapshots.push({
      timeSec: opts.timeSec,
      interpolation: opts.interpolation,
      nextPoses: res.nextPoses,
      changedChannels: res.changedChannels,
      lockedSet: res.lockedSet
    })
  }
  for (const [boneName, ch] of res.changedChannels.entries()) {
    if (res.lockedSet.has(boneName.toLowerCase())) continue
    const pose = res.nextPoses.get(boneName)
    if (ch.position) {
      recordChannelIfChanged({ ...opts, boneName, channel: 'position', value: pose?.position })
    }
    if (ch.rotation) {
      recordChannelIfChanged({ ...opts, boneName, channel: 'rotation', value: pose?.rotationDeg })
    }
  }
}

function sortBatchFrames(frames: readonly AnimPoseIkBatchFrame[]): AnimPoseIkBatchFrame[] {
  return frames
    .map((frame, i) => ({ frame, i }))
    .sort((a, b) => a.frame.timeSec - b.frame.timeSec || a.i - b.i)
    .map((x) => x.frame)
}

/** 复用单次 FBIK 上下文按时间升序批量重求解多帧末端轨迹，仅合并变动通道并自动欧拉解缠。 */
export function solvePoseIkBatchToClip(opts: {
  readonly doc: SceneDocument
  readonly clip: AnimationClip
  readonly rigMeta: RigPhysicsMeta
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly input: AnimPoseIkBatchInput
}): SolvePoseIkBatchOutput {
  const order = getFormatProfile(opts.doc.formatId).eulerOrder
  const decimate = Boolean(opts.input.decimate)
  const sorted = sortBatchFrames(opts.input.frames)
  const batchLocked = opts.input.lockedBones ?? opts.rigMeta.lockedBones ?? []
  const maxEffectors = Math.max(1, ...sorted.map((f) => f.limbs?.length ?? 0))
  const runner = createReusableFbikRunner(opts.doc, opts.rigMeta, { order, maxEffectors })
  const solvedBones = new Set<string>()
  const clampingWarnings: string[] = []
  const buckets = new Map<string, ChannelSampleBucket>()
  const changedKeys = new Map<string, ChangedChannelKey>()
  const snapshots: BatchFrameSnapshot[] = []
  for (const frame of sorted) {
    const frameInput = buildBatchFrameInput(frame, opts.input)
    const res = solvePoseFrameWithRunner(runner, {
      ...opts,
      sourceClip: opts.clip,
      frameInput,
      defaultLockedBones: batchLocked,
      order,
      timeSec: frame.timeSec,
      preserveBendHistory: true
    })
    recordFrameSolvedChannels(res, {
      timeSec: frame.timeSec,
      interpolation: frameInput.interpolation ?? 'linear',
      decimate,
      buckets,
      changedKeys,
      snapshots,
      solvedBones,
      clampingWarnings
    })
  }
  const finalBuckets = decimate ? buildDecimateBuckets(opts.clip, snapshots, changedKeys) : buckets
  const tStart = sorted[0]?.timeSec ?? 0
  const tEnd = sorted[sorted.length - 1]?.timeSec ?? tStart
  const nextClip = commitBatchBucketsToClip(opts.clip, finalBuckets, {
    decimate,
    posTolerance: Math.max(1e-5, opts.input.posTolerance ?? 0.15),
    rotToleranceDeg: Math.max(1e-4, opts.input.rotToleranceDeg ?? 1.0),
    order,
    endTimeSec: tEnd
  })
  return {
    clip: nextClip,
    frameCount: sorted.length,
    timeRangeSec: [tStart, tEnd],
    solvedBones: [...solvedBones],
    effectiveLockedBones: batchLocked,
    clampingWarnings,
    decimated: decimate
  }
}

/** 主进程批量末端轨迹重求解用例：按时间升序一次原子提交至草稿或活动剪辑。 */
export async function animPoseIkBatchOp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  input: AnimPoseIkBatchInput
): Promise<Result<AnimPoseIkBatchResult>> {
  if (input.frames.length < 1 || input.frames.length > 256) {
    return fail('invalid', 'frames 数量须在 1~256 之间', { code: 'invalid_request' })
  }
  const target = input.target ?? 'draft'
  const resolved = await resolveModelAnimContext(ctx, session, {
    target,
    clipName: input.clipName,
    requireClip: true
  })
  if (!isOk(resolved)) return resolved
  const v = resolved.value
  if (!v.activeClip || !v.targetSource) {
    return fail('invalid', '未找到可用的动画剪辑', { code: 'studio_anim_clip_not_found' })
  }
  const batchOut = solvePoseIkBatchToClip({
    doc: v.doc,
    clip: v.activeClip,
    rigMeta: v.sidecar.rigMeta,
    stanceBasePose: v.sidecar.stanceBasePose,
    input
  })
  const encoded = encodeBedrockAnimation(
    v.clips.map((c) => (c.name === batchOut.clip.name ? batchOut.clip : c)),
    { rawText: v.effectiveAnimText, preserveJsonc: true }
  )
  const summary = writeAnimEditResult(ctx, session, {
    target,
    label: `PoseIKBatch(${batchOut.frameCount})`,
    targetSource: v.targetSource,
    mountedFilePath: v.mountedFilePath,
    liveAnimText: v.liveAnimText,
    nextAnimText: encoded.text
  })
  return ok({
    tabId: session.tabId,
    target,
    clipName: batchOut.clip.name,
    frameCount: batchOut.frameCount,
    timeRangeSec: batchOut.timeRangeSec,
    solvedBones: batchOut.solvedBones,
    effectiveLockedBones: batchOut.effectiveLockedBones,
    clampingWarnings: batchOut.clampingWarnings,
    decimated: batchOut.decimated,
    summary
  })
}
