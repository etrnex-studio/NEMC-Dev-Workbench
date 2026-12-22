/** 次级弹簧模拟轨迹抽稀与剪辑区间烘焙工具。 */
import { unwrapEulerPair } from '../animation'
import type { AnimationClip, BoneTrack, EulerOrder, Keyframe, Vec3 } from '../ir'
import { getFormatProfile } from '../profile'
import { simulateSecondarySpringChain, type SecondarySpringSimOptions } from './secondary-spring'

const round4 = (n: number): number => (Object.is(n, -0) ? 0 : Number(n.toFixed(4)))

/** 对三维旋转采样序列执行 RDP 抽稀，返回线性插值关键帧列表。 */
export function decimateRotSeriesRdp(opts: {
  readonly times: readonly number[]
  readonly points: readonly Vec3[]
  readonly toleranceDeg: number
  readonly idPrefix: string
}): Keyframe[] {
  const { times, points, toleranceDeg, idPrefix } = opts
  if (times.length === 0) return []
  if (times.length === 1) {
    const v = points[0] ?? ([0, 0, 0] as Vec3)
    return [
      {
        id: `${idPrefix}_0`,
        time: times[0] ?? 0,
        interpolation: 'linear',
        uniform: false,
        dataPoints: [{ pre: [round4(v[0]), round4(v[1]), round4(v[2])] }]
      }
    ]
  }
  const keep = new Set<number>([0, times.length - 1])
  const split = (lo: number, hi: number): void => {
    if (hi - lo <= 1) return
    const [tLo, tHi] = [times[lo] ?? 0, times[hi] ?? 1]
    const span = Math.max(1e-8, tHi - tLo)
    const [a, b] = [points[lo] as Vec3, points[hi] as Vec3]
    let [maxErr, maxIdx] = [-1, -1]
    for (let i = lo + 1; i < hi; i++) {
      const alpha = ((times[i] ?? tLo) - tLo) / span
      const p = points[i] as Vec3
      const err = Math.hypot(
        p[0] - (a[0] + (b[0] - a[0]) * alpha),
        p[1] - (a[1] + (b[1] - a[1]) * alpha),
        p[2] - (a[2] + (b[2] - a[2]) * alpha)
      )
      if (err > maxErr) [maxErr, maxIdx] = [err, i]
    }
    if (maxErr > toleranceDeg && maxIdx > lo) {
      keep.add(maxIdx)
      split(lo, maxIdx)
      split(maxIdx, hi)
    }
  }
  split(0, times.length - 1)
  return [...keep]
    .sort((x, y) => x - y)
    .map((idx, seq) => {
      const v = points[idx] as Vec3
      return {
        id: `${idPrefix}_${seq}`,
        time: times[idx] ?? 0,
        interpolation: 'linear' as const,
        uniform: false,
        dataPoints: [{ pre: [round4(v[0]), round4(v[1]), round4(v[2])] }]
      }
    })
}

/** 将指定骨骼的旋转关键帧合并入剪辑的时间区间，保留区间外既有关键帧。 */
export function mergeRotationTrackRange(
  tracks: readonly BoneTrack[],
  opts: {
    readonly boneName: string
    readonly keyframes: readonly Keyframe[]
    readonly startTimeSec: number
    readonly endTimeSec: number
  }
): BoneTrack[] {
  const lower = opts.boneName.toLowerCase()
  const idx = tracks.findIndex(
    (tr) => tr.channel === 'rotation' && tr.boneName.toLowerCase() === lower
  )
  const existing = idx >= 0 ? tracks[idx] : undefined
  const kept = (existing?.keyframes ?? []).filter(
    (k) => k.time < opts.startTimeSec - 1e-4 || k.time > opts.endTimeSec + 1e-4
  )
  const merged = [...kept, ...opts.keyframes].sort((a, b) => a.time - b.time)
  const nextTracks = [...tracks]
  if (merged.length === 0) {
    return idx >= 0 ? nextTracks.filter((_, i) => i !== idx) : nextTracks
  }
  const quatFlag =
    existing?.quaternionInterpolation !== undefined
      ? { quaternionInterpolation: existing.quaternionInterpolation }
      : {}
  const nextTrack: BoneTrack = {
    boneName: existing?.boneName ?? opts.boneName,
    channel: 'rotation',
    ...quatFlag,
    keyframes: merged
  }
  if (idx >= 0) nextTracks[idx] = nextTrack
  else nextTracks.push(nextTrack)
  return nextTracks
}

function readNumericKeyframeVec3(kf: Keyframe): Vec3 | null {
  const dp = kf.dataPoints[0]
  const raw = dp?.post ?? dp?.pre
  if (!raw) return null
  const [x, y, z] = raw
  if (typeof x === 'number' && typeof y === 'number' && typeof z === 'number') {
    return [x, y, z]
  }
  return null
}

function findPrecedingRotSeed(
  clip: AnimationClip,
  boneName: string,
  rangeStart: number
): Vec3 | null {
  const lower = boneName.toLowerCase()
  const track = clip.tracks.find(
    (tr) => tr.channel === 'rotation' && tr.boneName.toLowerCase() === lower
  )
  if (!track) return null
  let bestTime = -Infinity
  let bestVec: Vec3 | null = null
  for (const kf of track.keyframes) {
    if (kf.time >= rangeStart - 1e-4 || kf.time <= bestTime) continue
    const vec = readNumericKeyframeVec3(kf)
    if (vec) {
      bestTime = kf.time
      bestVec = vec
    }
  }
  return bestVec
}

function buildBoneSpringKeyframes(
  frames: readonly {
    readonly time: number
    readonly bones: readonly { readonly rotationDeg: Vec3 }[]
  }[],
  bIdx: number,
  opts: { readonly tol: number; readonly seedDeg?: Vec3 | null; readonly order?: EulerOrder }
): Keyframe[] {
  const times = frames.map((f) => f.time)
  let points: Vec3[] = frames.map((f) => f.bones[bIdx]?.rotationDeg ?? ([0, 0, 0] as Vec3))
  if (opts.seedDeg && opts.order) {
    let prev: Vec3 = opts.seedDeg
    const order = opts.order
    points = points.map((pt) => {
      const unwrapped = unwrapEulerPair(prev, pt, order)
      prev = unwrapped
      return unwrapped
    })
  }
  return decimateRotSeriesRdp({ times, points, toleranceDeg: opts.tol, idPrefix: `kf_spr_${bIdx}` })
}

function bakeFullClipTracks(
  clip: AnimationClip,
  frames: readonly {
    readonly time: number
    readonly bones: readonly { readonly boneName: string; readonly rotationDeg: Vec3 }[]
  }[],
  tol: number
): AnimationClip {
  const firstBones = frames[0]?.bones ?? []
  const replacedByLower = new Map<string, BoneTrack>()
  firstBones.forEach((bone, bIdx) => {
    replacedByLower.set(bone.boneName.toLowerCase(), {
      boneName: bone.boneName,
      channel: 'rotation',
      keyframes: buildBoneSpringKeyframes(frames, bIdx, { tol })
    })
  })
  const tracks = clip.tracks.filter(
    (tr) => !(tr.channel === 'rotation' && replacedByLower.has(tr.boneName.toLowerCase()))
  )
  tracks.push(...replacedByLower.values())
  return { ...clip, tracks }
}

function bakeRangedClipTracks(
  clip: AnimationClip,
  frames: readonly {
    readonly time: number
    readonly bones: readonly { readonly boneName: string; readonly rotationDeg: Vec3 }[]
  }[],
  opts: { readonly tol: number; readonly order: EulerOrder }
): AnimationClip {
  const firstBones = frames[0]?.bones ?? []
  const rangeStart = frames[0]?.time ?? 0
  const rangeEnd = frames[frames.length - 1]?.time ?? clip.length
  let tracks: BoneTrack[] = [...clip.tracks]
  firstBones.forEach((bone, bIdx) => {
    const seedDeg = findPrecedingRotSeed(clip, bone.boneName, rangeStart)
    tracks = mergeRotationTrackRange(tracks, {
      boneName: bone.boneName,
      keyframes: buildBoneSpringKeyframes(frames, bIdx, {
        tol: opts.tol,
        seedDeg,
        order: opts.order
      }),
      startTimeSec: rangeStart,
      endTimeSec: rangeEnd
    })
  })
  return { ...clip, length: Math.max(clip.length, rangeEnd), tracks }
}

/** 将次级弹簧链模拟结果抽稀并烘焙回动画剪辑对应骨骼的 rotation 轨道（支持叠加与区间合并）。 */
export function bakeSecondaryChainToClip(
  opts: SecondarySpringSimOptions & { readonly rotToleranceDeg?: number }
): AnimationClip {
  const sim = simulateSecondarySpringChain({
    ...opts,
    ignoreChainRotationTracks: opts.ignoreChainRotationTracks ?? true
  })
  if (sim.frames.length === 0 || (sim.frames[0]?.bones.length ?? 0) === 0) return opts.clip
  const tol = opts.rotToleranceDeg ?? 0.5
  const hasRange = opts.startTimeSec !== undefined || opts.endTimeSec !== undefined
  const order = opts.eulerOrder ?? getFormatProfile(opts.doc.formatId).eulerOrder
  return hasRange
    ? bakeRangedClipTracks(opts.clip, sim.frames, { tol, order })
    : bakeFullClipTracks(opts.clip, sim.frames, tol)
}
