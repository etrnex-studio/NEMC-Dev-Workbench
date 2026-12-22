/** 批量 FBIK 轨迹采样桶构建、未变动中间帧峰值保留、欧拉解缠与 RDP 抽稀合并。 */
import {
  unwrapEulerPair,
  unwrapEulerTrack,
  type AnimationClip,
  type BoneChannel,
  type BoneTrack,
  type EulerOrder,
  type EvaluatedBonePose,
  type InterpolationMode,
  type Keyframe,
  type Vec3
} from '@workbench/mc-model-anim-engine'
import { upsertClipKeyframe } from './anim-ops.inspect'

const BATCH_TIME_EPS = 1e-4
const round4 = (n: number): number => (Object.is(n, -0) ? 0 : Number(n.toFixed(4)))
const roundVec3 = (v: Vec3): Vec3 => [round4(v[0]), round4(v[1]), round4(v[2])]

interface ChannelSample {
  readonly timeSec: number
  value: Vec3
  readonly interpolation: InterpolationMode
  readonly changed?: boolean
}

export interface ChannelSampleBucket {
  readonly boneName: string
  readonly channel: 'position' | 'rotation'
  readonly samples: ChannelSample[]
}

export interface BatchFrameSnapshot {
  readonly timeSec: number
  readonly interpolation: InterpolationMode
  readonly nextPoses: ReadonlyMap<string, EvaluatedBonePose>
  readonly changedChannels: ReadonlyMap<
    string,
    { readonly position?: boolean; readonly rotation?: boolean }
  >
  readonly lockedSet: ReadonlySet<string>
}

export interface ChangedChannelKey {
  readonly boneName: string
  readonly channel: 'position' | 'rotation'
}

function decimateSegmentRdp(opts: {
  readonly times: readonly number[]
  readonly points: readonly Vec3[]
  readonly lo: number
  readonly hi: number
  readonly tol: number
  readonly keep: Set<number>
}): void {
  if (opts.hi - opts.lo <= 1) return
  const tLo = opts.times[opts.lo] ?? 0
  const tHi = opts.times[opts.hi] ?? 1
  const span = Math.max(1e-8, tHi - tLo)
  const a = opts.points[opts.lo] as Vec3
  const b = opts.points[opts.hi] as Vec3
  let maxErr = -1
  let maxIdx = -1
  for (let i = opts.lo + 1; i < opts.hi; i++) {
    const alpha = ((opts.times[i] ?? tLo) - tLo) / span
    const p = opts.points[i] as Vec3
    const err = Math.hypot(
      p[0] - (a[0] + (b[0] - a[0]) * alpha),
      p[1] - (a[1] + (b[1] - a[1]) * alpha),
      p[2] - (a[2] + (b[2] - a[2]) * alpha)
    )
    if (err > maxErr) {
      maxErr = err
      maxIdx = i
    }
  }
  if (maxErr > opts.tol && maxIdx > opts.lo) {
    opts.keep.add(maxIdx)
    decimateSegmentRdp({ ...opts, hi: maxIdx })
    decimateSegmentRdp({ ...opts, lo: maxIdx })
  }
}

/** 追加单个采样点到对应通道桶（相同时间戳覆盖末尾）。 */
export function appendChannelSample(
  buckets: Map<string, ChannelSampleBucket>,
  entry: {
    readonly boneName: string
    readonly channel: 'position' | 'rotation'
    readonly timeSec: number
    readonly value: Vec3
    readonly interpolation: InterpolationMode
  }
): void {
  const key = `${entry.boneName.toLowerCase()}|${entry.channel}`
  let bucket = buckets.get(key)
  if (!bucket) {
    bucket = { boneName: entry.boneName, channel: entry.channel, samples: [] }
    buckets.set(key, bucket)
  }
  const sample: ChannelSample = {
    timeSec: entry.timeSec,
    value: [...entry.value] as Vec3,
    interpolation: entry.interpolation,
    changed: true
  }
  const last = bucket.samples[bucket.samples.length - 1]
  if (last && Math.abs(last.timeSec - entry.timeSec) <= BATCH_TIME_EPS) {
    bucket.samples[bucket.samples.length - 1] = sample
  } else {
    bucket.samples.push(sample)
  }
}

function readPoseChannelValue(
  poses: ReadonlyMap<string, EvaluatedBonePose>,
  boneName: string,
  channel: 'position' | 'rotation'
): Vec3 {
  let pose = poses.get(boneName)
  if (!pose) {
    const lower = boneName.toLowerCase()
    for (const [k, v] of poses.entries()) {
      if (k.toLowerCase() === lower) {
        pose = v
        break
      }
    }
  }
  const vec = channel === 'position' ? pose?.position : pose?.rotationDeg
  return vec ? [vec[0], vec[1], vec[2]] : [0, 0, 0]
}

function isFrameChannelChanged(
  snap: BatchFrameSnapshot,
  boneName: string,
  channel: 'position' | 'rotation'
): boolean {
  if (snap.lockedSet.has(boneName.toLowerCase())) return false
  const ch = snap.changedChannels.get(boneName)
  return Boolean(channel === 'position' ? ch?.position : ch?.rotation)
}

function findChangedSpanIndices(
  snapshots: readonly BatchFrameSnapshot[],
  entry: ChangedChannelKey
): readonly [number, number] | null {
  let first = -1
  let last = -1
  for (let i = 0; i < snapshots.length; i++) {
    const snap = snapshots[i] as BatchFrameSnapshot
    if (!isFrameChannelChanged(snap, entry.boneName, entry.channel)) continue
    if (first < 0) first = i
    last = i
  }
  return first >= 0 ? [first, last] : null
}

function readNumericKeyframeVec3(kf: Keyframe): Vec3 | null {
  const pre = kf.dataPoints[0]?.pre
  if (!pre) return null
  const [x, y, z] = pre
  return typeof x === 'number' && typeof y === 'number' && typeof z === 'number' ? [x, y, z] : null
}

function isKeyframeInUnchangedGap(time: number, samples: readonly ChannelSample[]): boolean {
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i] as ChannelSample
    const b = samples[i + 1] as ChannelSample
    if (time > a.timeSec + BATCH_TIME_EPS && time < b.timeSec - BATCH_TIME_EPS) {
      return !a.changed || !b.changed
    }
  }
  return false
}

function mergeUnchangedGapKeyframes(
  sourceClip: AnimationClip,
  entry: ChangedChannelKey,
  samples: ChannelSample[]
): void {
  if (samples.length < 2) return
  const lower = entry.boneName.toLowerCase()
  const track = sourceClip.tracks.find(
    (t) => t.boneName.toLowerCase() === lower && t.channel === entry.channel
  )
  if (!track || track.keyframes.length === 0) return
  const extras: ChannelSample[] = []
  for (const kf of track.keyframes) {
    if (!isKeyframeInUnchangedGap(kf.time, samples)) continue
    const vec = readNumericKeyframeVec3(kf)
    if (vec) extras.push({ timeSec: kf.time, value: vec, interpolation: kf.interpolation })
  }
  if (extras.length === 0) return
  samples.push(...extras)
  samples.sort((a, b) => a.timeSec - b.timeSec)
}

/** 针对 decimate 模式为每个变动通道构建完整时间序列（含未变动中间帧与间隙原有峰值帧）。 */
export function buildDecimateBuckets(
  sourceClip: AnimationClip,
  snapshots: readonly BatchFrameSnapshot[],
  changedKeys: ReadonlyMap<string, ChangedChannelKey>
): Map<string, ChannelSampleBucket> {
  const buckets = new Map<string, ChannelSampleBucket>()
  for (const [key, entry] of changedKeys.entries()) {
    const span = findChangedSpanIndices(snapshots, entry)
    if (!span) continue
    const samples: ChannelSample[] = []
    for (let i = span[0]; i <= span[1]; i++) {
      const snap = snapshots[i] as BatchFrameSnapshot
      const sample: ChannelSample = {
        timeSec: snap.timeSec,
        value: readPoseChannelValue(snap.nextPoses, entry.boneName, entry.channel),
        interpolation: snap.interpolation,
        changed: isFrameChannelChanged(snap, entry.boneName, entry.channel)
      }
      const last = samples[samples.length - 1]
      if (last && Math.abs(last.timeSec - sample.timeSec) <= BATCH_TIME_EPS) {
        samples[samples.length - 1] = sample
      } else {
        samples.push(sample)
      }
    }
    mergeUnchangedGapKeyframes(sourceClip, entry, samples)
    buckets.set(key, { boneName: entry.boneName, channel: entry.channel, samples })
  }
  return buckets
}

function findBoundaryRotSeed(
  keyframes: readonly Keyframe[],
  bound: number,
  side: 'before' | 'after'
): Vec3 | null {
  let bestTime = side === 'before' ? -Infinity : Infinity
  let bestVec: Vec3 | null = null
  for (const kf of keyframes) {
    const match =
      side === 'before'
        ? kf.time < bound - BATCH_TIME_EPS && kf.time > bestTime
        : kf.time > bound + BATCH_TIME_EPS && kf.time < bestTime
    if (!match) continue
    const vec = readNumericKeyframeVec3(kf)
    if (vec) [bestTime, bestVec] = [kf.time, vec]
  }
  return bestVec
}

function findExternalBoundaryRotSeeds(clip: AnimationClip, bucket: ChannelSampleBucket) {
  if (bucket.channel !== 'rotation' || bucket.samples.length === 0) {
    return { prevSeed: null, nextSeed: null }
  }
  const lo = bucket.samples[0]?.timeSec ?? 0
  const hi = bucket.samples[bucket.samples.length - 1]?.timeSec ?? lo
  const lower = bucket.boneName.toLowerCase()
  const track = clip.tracks.find(
    (t) => t.channel === 'rotation' && t.boneName.toLowerCase() === lower
  )
  if (!track) return { prevSeed: null, nextSeed: null }
  return {
    prevSeed: findBoundaryRotSeed(track.keyframes, lo, 'before'),
    nextSeed: findBoundaryRotSeed(track.keyframes, hi, 'after')
  }
}

function shiftBucketByBoundaryPhase(
  samples: readonly ChannelSample[],
  prevSeed: Vec3,
  nextSeed: Vec3
): void {
  const first = (samples[0] as ChannelSample).value
  const last = (samples[samples.length - 1] as ChannelSample).value
  const s0 = Math.round((prevSeed[0] - first[0] + (nextSeed[0] - last[0])) / 720) * 360
  const s1 = Math.round((prevSeed[1] - first[1] + (nextSeed[1] - last[1])) / 720) * 360
  const s2 = Math.round((prevSeed[2] - first[2] + (nextSeed[2] - last[2])) / 720) * 360
  if (s0 === 0 && s1 === 0 && s2 === 0) return
  for (const s of samples) s.value = [s.value[0] + s0, s.value[1] + s1, s.value[2] + s2]
}

function unwrapBucketRotations(
  clip: AnimationClip,
  bucket: ChannelSampleBucket,
  order: EulerOrder
): void {
  if (bucket.channel !== 'rotation' || bucket.samples.length === 0) return
  const { prevSeed, nextSeed } = findExternalBoundaryRotSeeds(clip, bucket)
  const samples = bucket.samples
  if (!prevSeed && nextSeed) {
    let anchor: Vec3 = nextSeed
    for (let i = samples.length - 1; i >= 0; i--) {
      anchor = unwrapEulerPair(anchor, (samples[i] as ChannelSample).value, order)
      ;(samples[i] as ChannelSample).value = anchor
    }
    return
  }
  let anchor: Vec3 | null = prevSeed
  for (const item of samples) {
    anchor = anchor ? unwrapEulerPair(anchor, item.value, order) : item.value
    item.value = anchor
  }
  if (prevSeed && nextSeed) shiftBucketByBoundaryPhase(samples, prevSeed, nextSeed)
}

function mergeDecimatedChannelTrack(
  clip: AnimationClip,
  bucket: ChannelSampleBucket,
  tol: number
): AnimationClip {
  const n = bucket.samples.length
  const times = bucket.samples.map((s) => s.timeSec)
  const points = bucket.samples.map((s) => s.value)
  const keep = new Set<number>([0, n - 1])
  decimateSegmentRdp({ times, points, lo: 0, hi: n - 1, tol, keep })
  const keptIndices = [...keep].sort((a, b) => a - b)
  const newKfs: Keyframe[] = keptIndices.map((idx) => {
    const s = bucket.samples[idx] as ChannelSample
    return {
      id: `kf_ikb_${bucket.boneName}_${bucket.channel}_${Math.round(s.timeSec * 1000)}`,
      time: round4(s.timeSec),
      interpolation: s.interpolation,
      uniform: false,
      dataPoints: [{ pre: roundVec3(s.value) }]
    }
  })
  const spanStart = times[0] ?? 0
  const spanEnd = times[n - 1] ?? spanStart
  const lower = bucket.boneName.toLowerCase()
  const tIdx = clip.tracks.findIndex(
    (t) => t.boneName.toLowerCase() === lower && t.channel === bucket.channel
  )
  const existing = tIdx >= 0 ? clip.tracks[tIdx] : undefined
  const keptOuter = (existing?.keyframes ?? []).filter(
    (k) => k.time < spanStart - BATCH_TIME_EPS || k.time > spanEnd + BATCH_TIME_EPS
  )
  const mergedKfs = [...keptOuter, ...newKfs].sort((a, b) => a.time - b.time)
  const nextTrack: BoneTrack = existing
    ? { ...existing, keyframes: mergedKfs }
    : { boneName: bucket.boneName, channel: bucket.channel, keyframes: mergedKfs }
  const nextTracks = [...clip.tracks]
  if (tIdx >= 0) nextTracks[tIdx] = nextTrack
  else nextTracks.push(nextTrack)
  return { ...clip, tracks: nextTracks }
}

function unwrapChangedRotationTracks(
  clip: AnimationClip,
  changedRotBones: ReadonlySet<string>,
  order: EulerOrder
): AnimationClip {
  if (changedRotBones.size === 0) return clip
  return {
    ...clip,
    tracks: clip.tracks.map((tr) =>
      tr.channel === 'rotation' && changedRotBones.has(tr.boneName.toLowerCase())
        ? unwrapEulerTrack(tr, { order })
        : tr
    )
  }
}

/** 将批量采样桶写回剪辑（自动欧拉解缠；decimate 仅对 >=3 采样点执行 RDP 并保留区间外帧）。 */
export function commitBatchBucketsToClip(
  sourceClip: AnimationClip,
  buckets: ReadonlyMap<string, ChannelSampleBucket>,
  opts: {
    readonly decimate: boolean
    readonly posTolerance: number
    readonly rotToleranceDeg: number
    readonly order: EulerOrder
    readonly endTimeSec: number
  }
): AnimationClip {
  let nextClip = sourceClip
  const changedRotBones = new Set<string>()
  for (const bucket of buckets.values()) {
    if (bucket.samples.length === 0) continue
    unwrapBucketRotations(sourceClip, bucket, opts.order)
    if (bucket.channel === 'rotation') changedRotBones.add(bucket.boneName.toLowerCase())
    if (opts.decimate && bucket.samples.length > 2) {
      const tol = bucket.channel === 'position' ? opts.posTolerance : opts.rotToleranceDeg
      nextClip = mergeDecimatedChannelTrack(nextClip, bucket, tol)
    } else {
      for (const s of bucket.samples) {
        nextClip = upsertClipKeyframe(nextClip, {
          boneName: bucket.boneName,
          channel: bucket.channel as BoneChannel,
          timeSec: s.timeSec,
          value: s.value,
          interpolation: s.interpolation
        })
      }
    }
  }
  const unwrapped = unwrapChangedRotationTracks(nextClip, changedRotBones, opts.order)
  return { ...unwrapped, length: Math.max(unwrapped.length, opts.endTimeSec) }
}
