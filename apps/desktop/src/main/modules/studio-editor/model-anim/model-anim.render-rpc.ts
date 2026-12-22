/** 模型与动作离屏渲染 RPC 用例：Contact Sheet 与慢放/原速动图预览导出。 */
import { diagnosePoseKinematics, type AnimationClip } from '@workbench/mc-model-anim-engine'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  AnimRenderSheetInput,
  AnimRenderSheetResult,
  ContactSheetViewAngle,
  RenderPreviewClipInput,
  RenderPreviewClipResult
} from '../../../../shared/dto/studio-editor'
import type { EditorRuntimeContext, EditorSession } from '../sessions'
import type { EditorRendererRpcPort } from '../studio-editor.ports'
import { resolveModelAnimContext, type ResolvedModelAnimContext } from './model-anim.context'
import { attachExternalPreviewForRpc, ensureModelAnimRuntime } from './model-anim.virtual'

const PREVIEW_CLIP_MAX_BYTES = Math.floor(3.2 * 1024 * 1024)
const PREVIEW_CLIP_RPC_TIMEOUT_MS = 30_000
const clampInt = (n: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, Math.round(n)))

async function resolveRenderSnapshot(
  ctx: EditorRuntimeContext,
  tabId: string,
  opts: { readonly target?: 'live' | 'draft' | 'overlay'; readonly clipName?: string }
) {
  return ctx.sessions.serial(tabId, async () => {
    const current = ctx.sessions.get(tabId)
    if (!current) return fail('invalid', '会话已关闭', { code: 'editor_tab_not_found' })
    const mode = opts.target === 'draft' ? 'draft' : opts.target === 'live' ? 'live' : 'auto'
    const resolved = await resolveModelAnimContext(ctx, current, {
      target: mode,
      clipName: opts.clipName,
      requireClip: Boolean(opts.clipName)
    })
    if (!isOk(resolved)) return resolved
    if (!resolved.value.activeClip && resolved.value.targetSource !== 'sidecar_only') {
      return fail('invalid', '未找到可用的动画剪辑', { code: 'studio_anim_clip_not_found' })
    }
    const rt = ensureModelAnimRuntime(current)
    const targetMode = opts.target ?? (rt.draft ? ('overlay' as const) : ('live' as const))
    return ok({ resolved: resolved.value, rt, targetMode })
  })
}

function buildCommonRpcPayload(
  cur: EditorSession,
  snap: {
    readonly resolved: ResolvedModelAnimContext
    readonly rt: ReturnType<typeof ensureModelAnimRuntime>
    readonly targetMode: 'live' | 'draft' | 'overlay'
  }
) {
  const attachments =
    snap.targetMode !== 'live' && snap.rt.draft?.draftAttachments
      ? snap.rt.draft.draftAttachments
      : snap.rt.attachments
  return {
    tabId: cur.tabId,
    clipName: snap.resolved.activeClip?.name ?? '',
    targetMode: snap.targetMode,
    animText: snap.resolved.liveAnimText,
    draftAnimText: snap.rt.draft?.draftAnimText ?? null,
    sidecarJson: cur.sidecarCurrentText ?? null,
    draftSidecarJson: snap.rt.draft?.draftSidecarJson ?? null,
    previewModel: attachExternalPreviewForRpc(cur, snap.rt.previewModel),
    attachments
  }
}

async function prepareRenderBase(
  ctx: EditorRuntimeContext,
  opts: {
    readonly session: EditorSession
    readonly rpc?: EditorRendererRpcPort
    readonly target?: 'live' | 'draft' | 'overlay'
    readonly clipName?: string
  }
) {
  const unavailable = fail('invalid', '渲染器窗口或 RPC 不可用，无法执行离屏渲染', {
    code: 'editor_renderer_unavailable'
  })
  if (!ctx.windows.windowOfTab(opts.session.tabId) || !opts.rpc) return unavailable
  const snapRes = await resolveRenderSnapshot(ctx, opts.session.tabId, opts)
  if (!isOk(snapRes)) return snapRes
  const cur = ctx.sessions.get(opts.session.tabId)
  const win = ctx.windows.windowOfTab(opts.session.tabId)
  if (!cur || !win) return unavailable
  const common = buildCommonRpcPayload(cur, snapRes.value)
  return ok({
    resolved: snapRes.value.resolved,
    targetMode: snapRes.value.targetMode,
    win,
    rpc: opts.rpc,
    common
  })
}

function summarizeSheetIssues(
  diagnosticsByTime: readonly ReturnType<typeof diagnosePoseKinematics>[]
): string[] {
  const out: string[] = []
  for (const d of diagnosticsByTime) {
    if (!d.comDiagnostics.balanced) {
      out.push(`t=${d.timeSec}s 重心超出足部支撑多边形 (margin=${d.supportMarginPx})`)
    }
    if (d.jointLimitViolations.length > 0) {
      out.push(`t=${d.timeSec}s 存在 ${d.jointLimitViolations.length} 处关节限位越界`)
    }
  }
  return out
}

function buildSheetRequestMeta(resolved: ResolvedModelAnimContext, input: AnimRenderSheetInput) {
  const clip = resolved.activeClip
  const timestamps = input.timestamps?.length
    ? [...input.timestamps]
    : clip
      ? [0, 0.33, 0.67, 1].map((r) => Number((Math.max(0.1, clip.length) * r).toFixed(3)))
      : [0]
  const views: ContactSheetViewAngle[] = input.views?.length
    ? [...input.views]
    : ['three_quarter', 'front', 'side']
  const diagnosticsByTime = timestamps.map((timeSec) =>
    diagnosePoseKinematics({
      doc: resolved.doc,
      ...(clip ? { clip } : { poses: new Map() }),
      timeSec,
      rigMeta: resolved.sidecar.rigMeta,
      stanceBasePose: resolved.sidecar.stanceBasePose
    })
  )
  return {
    timestamps,
    views,
    outputFormat: input.outputFormat ?? ('png' as const),
    cellWidth: input.cellWidth ?? 256,
    cellHeight: input.cellHeight ?? 256,
    showGuides: input.showGuides !== false,
    diagnosticsByTime
  }
}

/** 调度渲染器离屏 FBO 生成多时刻×多视角 Contact Sheet（PNG/WebP + 速度热力轨迹）并附数值运动学诊断。 */
export async function animRenderSheetOp(
  ctx: EditorRuntimeContext,
  opts: {
    readonly session: EditorSession
    readonly rpc?: EditorRendererRpcPort
    readonly input: AnimRenderSheetInput
  }
): Promise<Result<AnimRenderSheetResult>> {
  const prep = await prepareRenderBase(ctx, {
    ...opts,
    target: opts.input.target,
    clipName: opts.input.clipName
  })
  if (!isOk(prep)) return prep
  const { resolved, targetMode, win, rpc, common } = prep.value
  const meta = buildSheetRequestMeta(resolved, opts.input)
  const rpcRes = await rpc.request({
    windowId: win.windowId,
    tabId: opts.session.tabId,
    method: 'model-anim:render-contact-sheet',
    params: {
      ...common,
      timestamps: meta.timestamps,
      views: meta.views,
      cellWidth: meta.cellWidth,
      cellHeight: meta.cellHeight,
      showGuides: meta.showGuides,
      outputFormat: meta.outputFormat,
      ...(opts.input.motionTrails?.length ? { motionTrails: opts.input.motionTrails } : {})
    }
  })
  if (!isOk(rpcRes)) return rpcRes
  const mimeType =
    rpcRes.value.mimeType ?? (meta.outputFormat === 'webp' ? 'image/webp' : 'image/png')
  return ok({
    tabId: opts.session.tabId,
    clipName: common.clipName,
    target: targetMode,
    timestamps: meta.timestamps,
    views: meta.views,
    pngBase64: rpcRes.value.pngBase64,
    mimeType,
    imageBase64: rpcRes.value.imageBase64 ?? rpcRes.value.pngBase64,
    width: rpcRes.value.width,
    height: rpcRes.value.height,
    cellCount: rpcRes.value.cellCount,
    diagnosticsByTime: meta.diagnosticsByTime as unknown as Record<string, unknown>[],
    summaryIssues: summarizeSheetIssues(meta.diagnosticsByTime),
    ...(rpcRes.value.trailMetrics ? { trailMetrics: rpcRes.value.trailMetrics } : {})
  })
}

function normalizePreviewClipOptions(input: RenderPreviewClipInput, clip: AnimationClip | null) {
  const startTimeSec = Math.max(0, input.startTimeSec ?? 0)
  const clipEnd = Math.max(startTimeSec + 0.1, clip?.length ?? 1)
  const endTimeSec =
    input.endTimeSec !== undefined ? Math.max(startTimeSec + 0.05, input.endTimeSec) : clipEnd
  return {
    view: input.view ?? ('three_quarter' as const),
    format: input.format ?? ('gif' as const),
    playbackSpeed: input.playbackSpeed ?? ('1x' as const),
    fps: clampInt(input.fps ?? 12, 6, 24),
    maxFrames: clampInt(input.maxFrames ?? 24, 2, 48),
    width: clampInt(input.width ?? 256, 128, 384),
    height: clampInt(input.height ?? 256, 128, 384),
    startTimeSec,
    endTimeSec,
    showGuides: input.showGuides !== false
  }
}

/** 调度渲染器离屏 FBO 导出慢放/原速预览动图（GIF89a / APNG），含体积上限校验与速度热力轨迹。 */
export async function animRenderPreviewClipOp(
  ctx: EditorRuntimeContext,
  opts: {
    readonly session: EditorSession
    readonly rpc?: EditorRendererRpcPort
    readonly input: RenderPreviewClipInput
  }
): Promise<Result<RenderPreviewClipResult>> {
  const prep = await prepareRenderBase(ctx, {
    ...opts,
    target: opts.input.target,
    clipName: opts.input.clipName
  })
  if (!isOk(prep)) return prep
  const { resolved, targetMode, win, rpc, common } = prep.value
  const cfg = normalizePreviewClipOptions(opts.input, resolved.activeClip)
  const rpcRes = await rpc.request({
    windowId: win.windowId,
    tabId: opts.session.tabId,
    method: 'model-anim:render-preview-clip',
    timeoutMs: PREVIEW_CLIP_RPC_TIMEOUT_MS,
    params: {
      ...common,
      ...cfg,
      ...(opts.input.motionTrails?.length ? { motionTrails: opts.input.motionTrails } : {})
    }
  })
  if (!isOk(rpcRes)) return rpcRes
  if (rpcRes.value.byteLength > PREVIEW_CLIP_MAX_BYTES) {
    return fail('invalid', `预览动图体积超出上限（${rpcRes.value.byteLength} 字节）`, {
      code: 'invalid_request'
    })
  }
  return ok({
    tabId: opts.session.tabId,
    clipName: common.clipName,
    target: targetMode,
    view: cfg.view,
    format: rpcRes.value.format,
    mimeType: rpcRes.value.mimeType,
    dataBase64: rpcRes.value.dataBase64,
    byteLength: rpcRes.value.byteLength,
    width: rpcRes.value.width,
    height: rpcRes.value.height,
    frameCount: rpcRes.value.frameCount,
    fps: rpcRes.value.fps,
    playbackSpeed: cfg.playbackSpeed,
    durationSec: rpcRes.value.durationSec,
    startTimeSec: cfg.startTimeSec,
    endTimeSec: cfg.endTimeSec,
    ...(rpcRes.value.trailMetrics ? { trailMetrics: rpcRes.value.trailMetrics } : {})
  })
}
