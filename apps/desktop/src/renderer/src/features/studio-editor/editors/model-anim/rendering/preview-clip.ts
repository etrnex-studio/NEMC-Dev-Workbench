/** 离屏 WebGL2 动图预览导出器：支持 0.25x/0.5x/1x 慢放、3D 速度热力轨迹与 GIF89a/APNG 编码。 */
import {
  diagnosePoseKinematics,
  getFormatProfile,
  type AnimationClip,
  type ModelFormatProfile,
  type RigPhysicsMeta,
  type SceneDocument,
  type SingleSegmentBendConfig,
  type StanceBasePoseConfig
} from '@workbench/mc-model-anim-engine'
import { crc32 } from '@workbench/shared'
import * as THREE from 'three'
import type {
  ContactSheetViewAngle,
  MotionTrailMetric,
  MotionTrailSpec,
  RenderPreviewClipFormat,
  RenderPreviewClipPlaybackSpeed,
  RenderPreviewClipRpcResult
} from '../../../../../../../shared/dto/studio-editor'
import { createDraftGhostOverlay } from '../viewport/draft-ghost-overlay'
import { buildOffscreenMotionTrailsGroup } from '../viewport/motion-trail/motion-trail-tube'
import {
  annotateSheetLabels,
  applyPoseToGraph,
  compositeOverBackdrop,
  computeFrameBounds,
  createIsolatedContactScene,
  evaluateOffscreenPoseMap,
  positionCameraForView,
  uint8ToBase64
} from './contact-sheet-compose'
import type { MediaFrameInput } from './encoders/apng-encoder'
import { encodeApngBytes, encodeGifBytes } from './encoders/media-encoder'
import { createReusableFboSession } from './fbo-readback'
import { buildSceneGraphController, type AssembledSceneGraph } from './nodes'
import {
  syncHostViewportAttachments,
  type AttachmentEntry,
  type HostAttachmentSyncState
} from './viewport-attachments'

const PREVIEW_CLIP_MAX_BYTES = Math.floor(3.2 * 1024 * 1024)
const PREVIEW_CLIP_MAX_FRAMES = 48

const SPEED_FACTORS: Readonly<Record<RenderPreviewClipPlaybackSpeed, number>> = {
  '0.25x': 0.25,
  '0.5x': 0.5,
  '1x': 1
}

export interface PreviewClipRenderInput {
  readonly renderer: THREE.WebGLRenderer
  readonly doc: SceneDocument
  readonly profile?: ModelFormatProfile | null
  readonly threeTextures?: ReadonlyMap<string, THREE.Texture>
  readonly pixelDataMap?: ReadonlyMap<
    string,
    { readonly width: number; readonly height: number; readonly rgba: Uint8Array }
  >
  readonly liveClip: AnimationClip | null
  readonly draftClip: AnimationClip | null
  readonly targetMode: 'live' | 'draft' | 'overlay'
  readonly attachments?: readonly AttachmentEntry[]
  readonly view: ContactSheetViewAngle
  readonly format: RenderPreviewClipFormat
  readonly playbackSpeed: RenderPreviewClipPlaybackSpeed
  readonly fps: number
  readonly maxFrames: number
  readonly width: number
  readonly height: number
  readonly startTimeSec: number
  readonly endTimeSec: number
  readonly showGuides: boolean
  readonly motionTrails?: readonly MotionTrailSpec[]
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly draftStanceBasePose?: StanceBasePoseConfig
  readonly rigMeta?: RigPhysicsMeta | null
  readonly bendConfig?: SingleSegmentBendConfig
  readonly sourceDoc?: SceneDocument | null
  readonly vars?: Readonly<Record<string, number>>
  readonly customCrc32?: (buf: Uint8Array) => number
}

const clampInt = (n: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, Math.round(n)))

/** 按区间、倍速、帧率与最大帧数上限规划动图采样时间戳与帧延时。 */
export function planPreviewClipSchedule(opts: {
  readonly startTimeSec: number
  readonly endTimeSec: number
  readonly playbackSpeed: RenderPreviewClipPlaybackSpeed
  readonly fps: number
  readonly maxFrames: number
}): {
  readonly timestamps: readonly number[]
  readonly delayMs: number
  readonly durationSec: number
  readonly fps: number
} {
  const fps = clampInt(opts.fps, 6, 24)
  const maxFrames = clampInt(opts.maxFrames, 2, PREVIEW_CLIP_MAX_FRAMES)
  const t0 = Math.max(0, opts.startTimeSec)
  const span = Math.max(0.05, opts.endTimeSec - t0)
  const factor = SPEED_FACTORS[opts.playbackSpeed] ?? 1
  const durationSec = Number((span / factor).toFixed(3))
  const frameCount = Math.max(2, Math.min(maxFrames, Math.round(durationSec * fps)))
  const delayMs = Math.max(20, Math.round((durationSec * 1000) / frameCount))
  const timestamps: number[] = []
  for (let i = 0; i < frameCount; i++) {
    const ratio = frameCount > 1 ? i / (frameCount - 1) : 0
    timestamps.push(t0 + span * ratio)
  }
  return { timestamps, delayMs, durationSec, fps }
}

function computeStableClipBounds(opts: {
  readonly graph: AssembledSceneGraph
  readonly draftGhost: ReturnType<typeof createDraftGhostOverlay> | null
  readonly input: PreviewClipRenderInput
  readonly profile: ModelFormatProfile
  readonly baseClip: AnimationClip | null
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly timestamps: readonly number[]
  readonly attachmentsRevision: number
}): THREE.Box3 {
  const unionBox = new THREE.Box3()
  const rawBox = new THREE.Box3()
  const ghostBox = new THREE.Box3()
  const quatScratch = new THREE.Quaternion()
  const probeIndices = new Set([
    0,
    Math.floor(opts.timestamps.length / 2),
    opts.timestamps.length - 1
  ])
  for (const idx of probeIndices) {
    const t = opts.timestamps[idx] ?? opts.input.startTimeSec
    const poses = evaluateOffscreenPoseMap({
      doc: opts.input.doc,
      profile: opts.profile,
      clip: opts.baseClip,
      timeSec: t,
      vars: opts.input.vars,
      stanceBasePose: opts.stanceBasePose
    })
    applyPoseToGraph(opts.graph, poses, quatScratch)
    opts.draftGhost?.sync({
      enabled: true,
      graph: opts.graph,
      doc: opts.input.doc,
      draftClip: opts.input.draftClip,
      currentTime: t,
      poseEpoch: idx + 1,
      attachmentsRevision: opts.attachmentsRevision,
      vars: opts.input.vars,
      profile: opts.profile,
      stanceBasePose: opts.input.draftStanceBasePose ?? opts.input.stanceBasePose
    })
    unionBox.union(
      computeFrameBounds({ graph: opts.graph, draftGhost: opts.draftGhost, rawBox, ghostBox })
    )
  }
  return unionBox.isEmpty()
    ? new THREE.Box3(new THREE.Vector3(-8, 0, -8), new THREE.Vector3(8, 32, 8))
    : unionBox
}

function syncPreviewFramePose(opts: {
  readonly input: PreviewClipRenderInput
  readonly profile: ModelFormatProfile
  readonly graph: AssembledSceneGraph
  readonly comMarker: THREE.Mesh | null
  readonly draftGhost: ReturnType<typeof createDraftGhostOverlay> | null
  readonly baseClip: AnimationClip | null
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly timeSec: number
  readonly poseEpoch: number
  readonly attachmentsRevision: number
  readonly quatScratch: THREE.Quaternion
}): void {
  const poses = evaluateOffscreenPoseMap({
    doc: opts.input.doc,
    profile: opts.profile,
    clip: opts.baseClip,
    timeSec: opts.timeSec,
    vars: opts.input.vars,
    stanceBasePose: opts.stanceBasePose
  })
  applyPoseToGraph(opts.graph, poses, opts.quatScratch)
  if (opts.comMarker) {
    const diag = diagnosePoseKinematics({
      doc: opts.input.doc,
      clip: opts.baseClip,
      timeSec: opts.timeSec,
      rigMeta: opts.input.rigMeta ?? undefined,
      stanceBasePose: opts.stanceBasePose
    })
    opts.comMarker.position.set(diag.comWorldPos[0], 0.06, diag.comWorldPos[2])
  }
  opts.draftGhost?.sync({
    enabled: true,
    graph: opts.graph,
    doc: opts.input.doc,
    draftClip: opts.input.draftClip,
    currentTime: opts.timeSec,
    poseEpoch: opts.poseEpoch,
    attachmentsRevision: opts.attachmentsRevision,
    vars: opts.input.vars,
    profile: opts.profile,
    stanceBasePose: opts.input.draftStanceBasePose ?? opts.input.stanceBasePose
  })
}

function resolveClipAndStance(input: PreviewClipRenderInput) {
  const isDraft = input.targetMode === 'draft'
  return {
    baseClip: isDraft ? (input.draftClip ?? input.liveClip) : input.liveClip,
    stanceBasePose: isDraft
      ? (input.draftStanceBasePose ?? input.stanceBasePose)
      : input.stanceBasePose
  }
}

function capturePreviewFrames(opts: {
  readonly input: PreviewClipRenderInput
  readonly profile: ModelFormatProfile
  readonly scene: THREE.Scene
  readonly comMarker: THREE.Mesh | null
  readonly graph: AssembledSceneGraph
  readonly draftGhost: ReturnType<typeof createDraftGhostOverlay> | null
  readonly attachmentsRevision: number
  readonly width: number
  readonly height: number
  readonly timestamps: readonly number[]
  readonly delayMs: number
}): MediaFrameInput[] {
  const { input, width, height } = opts
  const { baseClip, stanceBasePose } = resolveClipAndStance(input)
  const box = computeStableClipBounds({ ...opts, baseClip, stanceBasePose })
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 2000)
  positionCameraForView(camera, box, { view: input.view, aspect: width / height })
  const quatScratch = new THREE.Quaternion()
  const fbo = createReusableFboSession()
  const frames: MediaFrameInput[] = []
  try {
    for (let i = 0; i < opts.timestamps.length; i++) {
      const t = opts.timestamps[i] ?? input.startTimeSec
      syncPreviewFramePose({
        ...opts,
        baseClip,
        stanceBasePose,
        timeSec: t,
        poseEpoch: i + 10,
        quatScratch
      })
      const raw = fbo.capture(
        input.renderer,
        [{ scene: opts.scene, camera, x: 0, y: 0, width, height, clear: true }],
        { width, height, transparentBackground: true }
      )
      const rgba = annotateSheetLabels(compositeOverBackdrop(raw), { width, height }, [
        { x: 0, y: 0, label: `${t.toFixed(2)}s · ${input.playbackSpeed}` }
      ])
      frames.push({ rgba, delayMs: opts.delayMs })
    }
    return frames
  } finally {
    fbo.dispose()
  }
}

function mountPreviewTrails(
  scene: THREE.Scene,
  input: PreviewClipRenderInput,
  profile: ModelFormatProfile
): { readonly metrics: readonly MotionTrailMetric[]; readonly dispose: () => void } {
  if (!input.motionTrails?.length) return { metrics: [], dispose: () => {} }
  const isLive = input.targetMode === 'live'
  const built = buildOffscreenMotionTrailsGroup({
    doc: input.doc,
    clip: isLive ? input.liveClip : (input.draftClip ?? input.liveClip),
    specs: input.motionTrails,
    attachments: input.attachments,
    startTimeSec: input.startTimeSec,
    endTimeSec: input.endTimeSec,
    vars: input.vars,
    profile,
    stanceBasePose: isLive
      ? input.stanceBasePose
      : (input.draftStanceBasePose ?? input.stanceBasePose)
  })
  scene.add(built.group)
  return { metrics: built.metrics, dispose: built.dispose }
}

function initPreviewSceneContent(
  scene: THREE.Scene,
  input: PreviewClipRenderInput,
  profile: ModelFormatProfile
) {
  const graph = buildSceneGraphController(input.doc, {
    profile,
    viewportMode: 'textured',
    texturesById: input.threeTextures ?? new Map(),
    pixelDataByTextureId: input.pixelDataMap ?? new Map(),
    flipbookTime: 0,
    sourceDoc: input.sourceDoc,
    bendConfig: input.bendConfig
  })
  scene.add(graph.root)
  const attState: HostAttachmentSyncState = {
    attachmentsHandle: null,
    attachmentsStructKey: '',
    attachmentsFullSig: '',
    attachmentsRevision: 0,
    requestRender: () => undefined
  }
  if (input.attachments?.length) {
    syncHostViewportAttachments(attState, {
      graph,
      doc: input.doc,
      st: { displayModeActive: false, viewportMode: 'textured' },
      attachments: input.attachments,
      threeTextures: input.threeTextures ?? new Map()
    })
  }
  const trails = mountPreviewTrails(scene, input, profile)
  const draftGhost =
    input.targetMode === 'overlay' && input.draftClip ? createDraftGhostOverlay() : null
  if (draftGhost) {
    draftGhost.setAttachmentsRevision?.(attState.attachmentsRevision)
    scene.add(draftGhost.root)
  }
  return { graph, attState, trails, draftGhost }
}

function runPreviewClipCapture(
  input: PreviewClipRenderInput,
  profile: ModelFormatProfile,
  dims: {
    readonly width: number
    readonly height: number
    readonly timestamps: readonly number[]
    readonly delayMs: number
  }
) {
  const isolated = createIsolatedContactScene(input.showGuides, profile.centeredGrid)
  let content: ReturnType<typeof initPreviewSceneContent> | null = null
  try {
    content = initPreviewSceneContent(isolated.scene, input, profile)
    const frames = capturePreviewFrames({
      input,
      profile,
      scene: isolated.scene,
      comMarker: isolated.comMarker,
      graph: content.graph,
      draftGhost: content.draftGhost,
      attachmentsRevision: content.attState.attachmentsRevision,
      ...dims
    })
    return { frames, trailMetrics: content.trails.metrics }
  } finally {
    content?.attState.attachmentsHandle?.dispose()
    content?.trails.dispose()
    content?.draftGhost?.dispose()
    content?.graph.dispose()
    isolated.disposeGuides()
  }
}

/** 离屏渲染并编码慢放/原速预览动图（GIF89a / APNG），校验体积 <= 3.2MB 并返回 Base64 与轨迹指标。 */
export async function renderPreviewClip(
  input: PreviewClipRenderInput
): Promise<RenderPreviewClipRpcResult> {
  const width = clampInt(input.width, 128, 384)
  const height = clampInt(input.height, 128, 384)
  const schedule = planPreviewClipSchedule(input)
  const profile = input.profile ?? getFormatProfile(input.doc.formatId)
  const { frames, trailMetrics } = runPreviewClipCapture(input, profile, {
    width,
    height,
    timestamps: schedule.timestamps,
    delayMs: schedule.delayMs
  })
  const bytes =
    input.format === 'apng'
      ? await encodeApngBytes(frames, {
          width,
          height,
          loopCount: 0,
          crc32: input.customCrc32 ?? crc32
        })
      : encodeGifBytes(frames, { width, height, loopCount: 0 })
  if (bytes.byteLength > PREVIEW_CLIP_MAX_BYTES) {
    throw new Error(
      `预览动图体积超出上限（${bytes.byteLength} > ${PREVIEW_CLIP_MAX_BYTES} 字节），请降低分辨率或帧数`
    )
  }
  return {
    format: input.format,
    mimeType: input.format === 'apng' ? 'image/png' : 'image/gif',
    dataBase64: uint8ToBase64(bytes),
    byteLength: bytes.byteLength,
    width,
    height,
    frameCount: frames.length,
    fps: schedule.fps,
    durationSec: schedule.durationSec,
    ...(trailMetrics.length > 0 ? { trailMetrics } : {})
  }
}
