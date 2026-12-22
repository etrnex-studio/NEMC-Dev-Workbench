/** 4 棱 3D Tube 运动轨迹网格与速度热力顶点着色器（规避 Windows ANGLE gl.lineWidth=1 限制）。 */
import {
  computeAttachmentTipWorldPos,
  resolvePropTipLocalPos,
  type AnimationClip,
  type Mat4Tuple,
  type ModelFormatProfile,
  type SceneDocument,
  type StanceBasePoseConfig,
  type Vec3
} from '@workbench/mc-model-anim-engine'
import * as THREE from 'three'
import type {
  MotionTrailColorMode,
  MotionTrailMetric,
  MotionTrailSpec
} from '../../../../../../../../shared/dto/studio-editor'
import type { AttachmentEntry } from '../../rendering/viewport-attachments'
import { evalWorldTransforms } from './motion-trail-math'

const MAX_RENDER_TRAILS = 8
const TUBE_SIDES = 4
const DEFAULT_TUBE_RADIUS_PX = 0.28

const HEATMAP_LOW: readonly [number, number, number] = [56 / 255, 189 / 255, 248 / 255]
const HEATMAP_MID: readonly [number, number, number] = [245 / 255, 196 / 255, 81 / 255]
const HEATMAP_HIGH: readonly [number, number, number] = [248 / 255, 113 / 255, 113 / 255]

export interface TrailWorldSample {
  readonly time: number
  readonly worldPos: Vec3
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const round3 = (n: number): number => Number(n.toFixed(3))

/** 按归一化速度 [0, 1] 采样三段热力色阶：0.0 蓝(#38BDF8) -> 0.5 金(#F5C451) -> 1.0 红(#F87171)。 */
export function sampleSpeedHeatmapColor(normSpeed: number): readonly [number, number, number] {
  const s = Math.max(0, Math.min(1, Number.isFinite(normSpeed) ? normSpeed : 0))
  if (s <= 0.5) {
    const u = s * 2
    return [
      lerp(HEATMAP_LOW[0], HEATMAP_MID[0], u),
      lerp(HEATMAP_LOW[1], HEATMAP_MID[1], u),
      lerp(HEATMAP_LOW[2], HEATMAP_MID[2], u)
    ]
  }
  const u = (s - 0.5) * 2
  return [
    lerp(HEATMAP_MID[0], HEATMAP_HIGH[0], u),
    lerp(HEATMAP_MID[1], HEATMAP_HIGH[1], u),
    lerp(HEATMAP_MID[2], HEATMAP_HIGH[2], u)
  ]
}

function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
}

function computeTrailArcLength(samples: readonly TrailWorldSample[]): number {
  let arc = 0
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i]
    const b = samples[i + 1]
    if (a && b) arc += dist3(a.worldPos, b.worldPos)
  }
  return arc
}

function samplePointSpeed(samples: readonly TrailWorldSample[], idx: number): number {
  const prev = samples[Math.max(0, idx - 1)]
  const next = samples[Math.min(samples.length - 1, idx + 1)]
  if (!prev || !next) return 0
  const dt = next.time - prev.time
  return dt > 1e-6 ? dist3(prev.worldPos, next.worldPos) / dt : 0
}

/** 计算 3D 轨迹采样点的逐点速率、峰值速率时刻与总弧长（像素单位）。 */
function computeTrailVelocityMetrics(
  target: string,
  samples: readonly TrailWorldSample[]
): { readonly speeds: readonly number[]; readonly metric: MotionTrailMetric } {
  if (samples.length < 2) {
    return {
      speeds: samples.map(() => 0),
      metric: {
        target,
        peakSpeedPxPerSec: 0,
        peakSpeedTimeSec: samples[0]?.time ?? 0,
        arcLengthPx: 0
      }
    }
  }
  const arcLength = computeTrailArcLength(samples)
  const speeds: number[] = []
  let peakSpeed = 0
  let peakTime = samples[0]?.time ?? 0
  for (let i = 0; i < samples.length; i++) {
    const spd = samplePointSpeed(samples, i)
    speeds.push(spd)
    if (spd > peakSpeed) {
      peakSpeed = spd
      peakTime = samples[i]?.time ?? peakTime
    }
  }
  return {
    speeds,
    metric: {
      target,
      peakSpeedPxPerSec: round3(peakSpeed),
      peakSpeedTimeSec: round3(peakTime),
      arcLengthPx: round3(arcLength)
    }
  }
}

function parseSolidRgb(color?: string | number): readonly [number, number, number] {
  const c = new THREE.Color()
  if (typeof color === 'number') {
    c.setHex(color)
  } else if (typeof color === 'string' && color.trim()) {
    c.set(color.trim())
  } else {
    c.setHex(0x38bdf8)
  }
  return [c.r, c.g, c.b]
}

function computeInitialFrame(tangent: THREE.Vector3): {
  readonly normal: THREE.Vector3
  readonly binormal: THREE.Vector3
} {
  const up = Math.abs(tangent.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const normal = new THREE.Vector3().crossVectors(tangent, up).normalize()
  const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize()
  return { normal, binormal }
}

function buildTubeFrames(points: readonly THREE.Vector3[]): readonly {
  readonly normal: THREE.Vector3
  readonly binormal: THREE.Vector3
}[] {
  const n = points.length
  const tangents: THREE.Vector3[] = []
  for (let i = 0; i < n; i++) {
    const p0 = points[Math.max(0, i - 1)] ?? new THREE.Vector3()
    const p1 = points[Math.min(n - 1, i + 1)] ?? new THREE.Vector3()
    const t = new THREE.Vector3().subVectors(p1, p0)
    if (t.lengthSq() <= 1e-10) t.set(0, 1, 0)
    else t.normalize()
    tangents.push(t)
  }
  const first = computeInitialFrame(tangents[0] ?? new THREE.Vector3(0, 1, 0))
  const frames: { readonly normal: THREE.Vector3; readonly binormal: THREE.Vector3 }[] = [first]
  const q = new THREE.Quaternion()
  for (let i = 1; i < n; i++) {
    const prev = frames[i - 1] ?? first
    const tPrev = tangents[i - 1] ?? new THREE.Vector3(0, 1, 0)
    const tCur = tangents[i] ?? tPrev
    q.setFromUnitVectors(tPrev, tCur)
    const normal = prev.normal.clone().applyQuaternion(q).normalize()
    const binormal = new THREE.Vector3().crossVectors(tCur, normal).normalize()
    frames.push({ normal, binormal })
  }
  return frames
}

function appendTubeIndices(ringCount: number): number[] {
  const indices: number[] = []
  for (let i = 0; i < ringCount - 1; i++) {
    const baseA = i * TUBE_SIDES
    const baseB = (i + 1) * TUBE_SIDES
    for (let s = 0; s < TUBE_SIDES; s++) {
      const sNext = (s + 1) % TUBE_SIDES
      const a0 = baseA + s
      const a1 = baseA + sNext
      const b0 = baseB + s
      const b1 = baseB + sNext
      indices.push(a0, b0, a1, a1, b0, b1)
    }
  }
  return indices
}

/** 构建 4 棱 3D Tube BufferGeometry（附顶点色属性），支持纯色与速度热力两种着色模式。 */
export function buildMotionTrailTubeGeometry(opts: {
  readonly target?: string
  readonly samples: readonly TrailWorldSample[]
  readonly radiusPx?: number
  readonly colorMode?: MotionTrailColorMode
  readonly solidColor?: string | number
}): {
  readonly geometry: THREE.BufferGeometry
  readonly metric: MotionTrailMetric
} {
  const { speeds, metric } = computeTrailVelocityMetrics(opts.target ?? '', opts.samples)
  const geo = new THREE.BufferGeometry()
  if (opts.samples.length < 2) return { geometry: geo, metric }
  const radius = Math.max(0.05, Math.min(8, opts.radiusPx ?? DEFAULT_TUBE_RADIUS_PX))
  const points = opts.samples.map((s) => new THREE.Vector3(...s.worldPos))
  const frames = buildTubeFrames(points)
  const positions = new Float32Array(points.length * TUBE_SIDES * 3)
  const colors = new Float32Array(points.length * TUBE_SIDES * 3)
  const solidRgb = parseSolidRgb(opts.solidColor)
  const useHeatmap = (opts.colorMode ?? 'speed_heatmap') === 'speed_heatmap'
  const invMax = metric.peakSpeedPxPerSec > 1e-4 ? 1 / metric.peakSpeedPxPerSec : 0
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    const f = frames[i]
    if (!p || !f) continue
    const rgb = useHeatmap ? sampleSpeedHeatmapColor((speeds[i] ?? 0) * invMax) : solidRgb
    for (let s = 0; s < TUBE_SIDES; s++) {
      const ang = (s * Math.PI * 2) / TUBE_SIDES + Math.PI * 0.25
      const ca = Math.cos(ang) * radius
      const sa = Math.sin(ang) * radius
      const off = (i * TUBE_SIDES + s) * 3
      positions[off] = p.x + f.normal.x * ca + f.binormal.x * sa
      positions[off + 1] = p.y + f.normal.y * ca + f.binormal.y * sa
      positions[off + 2] = p.z + f.normal.z * ca + f.binormal.z * sa
      colors[off] = rgb[0]
      colors[off + 1] = rgb[1]
      colors[off + 2] = rgb[2]
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.setIndex(appendTubeIndices(points.length))
  geo.computeBoundingSphere()
  return { geometry: geo, metric }
}

/** 解析 prop:<id>:tip 轨迹目标格式；若非挂件刀尖格式则返回 null。 */
function parsePropTipTarget(target: string): string | null {
  const m = /^prop:([^:]+):tip$/i.exec(target.trim())
  return m?.[1] ?? null
}

function findHostNodeIdByName(doc: SceneDocument, name: string): string | null {
  const lower = name.toLowerCase()
  let ciId: string | null = null
  for (const node of Object.values(doc.nodes)) {
    if (node.kind !== 'group' && node.kind !== 'locator') continue
    if (node.name === name) return node.id
    if (!ciId && node.name.toLowerCase() === lower) ciId = node.id
  }
  return ciId
}

interface ResolvedTrailTarget {
  readonly spec: MotionTrailSpec
  readonly nodeId: string
  readonly attachment?: AttachmentEntry
  readonly tipLocal?: Vec3
}

function resolveTrailTargetSpecs(
  doc: SceneDocument,
  specs: readonly MotionTrailSpec[],
  attachments: readonly AttachmentEntry[]
): readonly ResolvedTrailTarget[] {
  const out: ResolvedTrailTarget[] = []
  for (const spec of specs.slice(0, MAX_RENDER_TRAILS)) {
    const propId = parsePropTipTarget(spec.target)
    if (propId) {
      const att = attachments.find((a) => a.id === propId)
      if (!att) continue
      const anchorId =
        findHostNodeIdByName(doc, att.targetBone) ??
        findHostNodeIdByName(doc, 'rightItem') ??
        findHostNodeIdByName(doc, 'leftItem')
      if (!anchorId) continue
      out.push({
        spec,
        nodeId: anchorId,
        attachment: att,
        tipLocal: resolvePropTipLocalPos(att.doc)
      })
      continue
    }
    const nodeId = findHostNodeIdByName(doc, spec.target)
    if (nodeId) out.push({ spec, nodeId })
  }
  return out
}

function sampleSingleTrailTarget(opts: {
  readonly target: ResolvedTrailTarget
  readonly doc: SceneDocument
  readonly clip: AnimationClip
  readonly t0: number
  readonly t1: number
  readonly vars?: Readonly<Record<string, number>>
  readonly profile?: ModelFormatProfile
  readonly stanceBasePose?: StanceBasePoseConfig
}): TrailWorldSample[] {
  const steps = Math.max(4, Math.min(240, Math.round(opts.target.spec.samples ?? 32)))
  const samples: TrailWorldSample[] = []
  for (let i = 0; i <= steps; i++) {
    const timeSec = opts.t0 + ((opts.t1 - opts.t0) * i) / steps
    const tf = evalWorldTransforms({
      doc: opts.doc,
      clip: opts.clip,
      timeSec,
      vars: opts.vars,
      profile: opts.profile,
      stanceBasePose: opts.stanceBasePose
    }).get(opts.target.nodeId)
    if (!tf) continue
    if (opts.target.attachment && opts.target.tipLocal) {
      const worldPos = computeAttachmentTipWorldPos({
        boneWorldMat: tf.worldMat.elements as unknown as Mat4Tuple,
        offset: opts.target.attachment.offset,
        rotationDeg: opts.target.attachment.rotationDeg,
        scale: opts.target.attachment.scale,
        tipLocal: opts.target.tipLocal
      })
      samples.push({ time: timeSec, worldPos })
    } else {
      samples.push({ time: timeSec, worldPos: tf.worldPos })
    }
  }
  return samples
}

function populateOffscreenTrails(
  opts: {
    readonly doc: SceneDocument
    readonly clip: AnimationClip
    readonly specs: readonly MotionTrailSpec[]
    readonly attachments: readonly AttachmentEntry[]
    readonly startTimeSec?: number
    readonly endTimeSec?: number
    readonly vars?: Readonly<Record<string, number>>
    readonly profile?: ModelFormatProfile
    readonly stanceBasePose?: StanceBasePoseConfig
  },
  out: {
    readonly group: THREE.Group
    readonly mat: THREE.MeshBasicMaterial
    readonly geos: THREE.BufferGeometry[]
    readonly metrics: MotionTrailMetric[]
  }
): void {
  const resolved = resolveTrailTargetSpecs(opts.doc, opts.specs, opts.attachments)
  const t0 = Math.max(0, opts.startTimeSec ?? 0)
  const t1 = Math.max(t0 + 1e-4, opts.endTimeSec ?? Math.max(0.1, opts.clip.length || 1))
  for (const target of resolved) {
    const samples = sampleSingleTrailTarget({ ...opts, target, t0, t1 })
    const built = buildMotionTrailTubeGeometry({
      target: target.spec.target,
      samples,
      radiusPx: target.spec.radiusPx,
      colorMode: target.spec.colorMode ?? 'speed_heatmap',
      solidColor: target.spec.color
    })
    out.metrics.push(built.metric)
    if (samples.length < 2) {
      built.geometry.dispose()
      continue
    }
    out.geos.push(built.geometry)
    const mesh = new THREE.Mesh(built.geometry, out.mat)
    mesh.renderOrder = 10
    out.group.add(mesh)
  }
}

/** 为 Contact Sheet / Preview Clip 离屏场景构建 3D 速度热力轨迹组与轨迹速率指标（支持骨骼与 prop:<id>:tip）。 */
export function buildOffscreenMotionTrailsGroup(opts: {
  readonly doc: SceneDocument
  readonly clip: AnimationClip | null
  readonly specs: readonly MotionTrailSpec[]
  readonly attachments?: readonly AttachmentEntry[]
  readonly startTimeSec?: number
  readonly endTimeSec?: number
  readonly vars?: Readonly<Record<string, number>>
  readonly profile?: ModelFormatProfile
  readonly stanceBasePose?: StanceBasePoseConfig
}): {
  readonly group: THREE.Group
  readonly metrics: readonly MotionTrailMetric[]
  readonly dispose: () => void
} {
  const group = new THREE.Group()
  group.name = 'offscreen_motion_trails'
  const metrics: MotionTrailMetric[] = []
  const geos: THREE.BufferGeometry[] = []
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  if (opts.clip && opts.specs.length > 0) {
    populateOffscreenTrails(
      { ...opts, clip: opts.clip, attachments: opts.attachments ?? [] },
      { group, mat, geos, metrics }
    )
  }
  return {
    group,
    metrics,
    dispose: () => {
      for (const g of geos) g.dispose()
      mat.dispose()
    }
  }
}
