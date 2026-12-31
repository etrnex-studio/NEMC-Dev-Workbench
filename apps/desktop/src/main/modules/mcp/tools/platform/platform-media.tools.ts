/** 开发者平台媒体文件上传工具：支持单文件/批量上传及 promoDir 目录映射，弹窗前完成路径、魔数与尺寸校验。 */
import { z } from 'zod'
import { fail, isOk, ok, type Failure, type Result } from '@workbench/shared'
import type { EditorFormPatch } from '../../../../../shared/editor/editor-form.schema'
import { defineTool, type ApprovalArgs, type ToolContext } from '../define'
import {
  extOf,
  isSafeAbsPath,
  isVideoTarget,
  MEDIA_TARGETS,
  PROMOTION_SLOT_KEYS,
  validateLocalMediaItems,
  type AllowedPromotionSlot,
  type MediaItemInput,
  type MediaTarget,
  type PreparedMediaUpload,
  type ValidatedMediaItem
} from './platform-media-validate'

const CONFIRM =
  '这是对开发者平台的文件上传操作：只在用户明确要求时调用；未开启“强制解禁权限”时只能每次询问或停用，被拒绝时不要重试。'

const localAbsPathSchema = z
  .string()
  .trim()
  .min(1)
  .max(1024)
  .refine(isSafeAbsPath, '必须为本机绝对路径，且不能包含 UNC 路径、.. 或控制字符')

const mediaItemSchema = z
  .object({
    target: z
      .enum(MEDIA_TARGETS)
      .describe(
        '上传目标：channel 槽位图、banner 推广横幅(940x450)、video_cover 视频封面(992x558)、video 宣传视频、proof 版权证明、rich 富文本插图、achievement_bg 成就底图(1000x1625)、promotion 推广位图、review_activity_image 评测配图、review_activity_video 评测视频'
      ),
    filePath: localAbsPathSchema.describe('本机媒体文件绝对路径（禁止符号链接与 UNC 路径）'),
    slotId: z
      .number()
      .int()
      .min(1)
      .max(999_999)
      .optional()
      .describe('仅 target=channel 时必填，如 5 为组件图标、1001~1003 为轮播图（禁止槽位 7）'),
    promotionSlot: z
      .enum(PROMOTION_SLOT_KEYS)
      .optional()
      .describe('target=promotion 时指定推广位规格预设'),
    width: z
      .number()
      .int()
      .min(1)
      .max(4096)
      .optional()
      .describe('target=promotion 未传预设时必填宽'),
    height: z
      .number()
      .int()
      .min(1)
      .max(4096)
      .optional()
      .describe('target=promotion 未传预设时必填高')
  })
  .strict()

interface UploadedMediaResult {
  readonly target: MediaTarget
  readonly filePath: string
  readonly fileName: string
  readonly width: number
  readonly height: number
  readonly size: number
  readonly slotId?: number
  readonly promotionSlot?: AllowedPromotionSlot
  readonly durationSec?: number
  readonly uploadId?: string
  readonly previewUrl?: string
  readonly url?: string
}

const ZOD_CUSTOM = 'custom' as const

function addIssue(ctx: z.RefinementCtx, path: (string | number)[], message: string): void {
  ctx.addIssue({ code: ZOD_CUSTOM, path, message })
}

function refineSlot(item: MediaItemInput, index: number, ctx: z.RefinementCtx): void {
  if (item.target === 'channel') {
    if (item.slotId === undefined)
      addIssue(ctx, ['items', index, 'slotId'], 'target=channel 时必须提供 slotId')
    if (item.slotId === 7)
      addIssue(ctx, ['items', index, 'slotId'], '槽位 7 为会员角标图，禁止上传')
    return
  }
  if (item.slotId !== undefined)
    addIssue(ctx, ['items', index, 'slotId'], '仅 target=channel 时允许传 slotId')
}

function refinePromotion(item: MediaItemInput, index: number, ctx: z.RefinementCtx): void {
  const hasDim = item.width !== undefined || item.height !== undefined
  if (item.target === 'promotion') {
    if (!item.promotionSlot && (item.width === undefined || item.height === undefined)) {
      addIssue(
        ctx,
        ['items', index, 'promotionSlot'],
        'target=promotion 时必须传 promotionSlot 或同时传 width 与 height'
      )
    }
    return
  }
  if (item.promotionSlot !== undefined || hasDim) {
    addIssue(
      ctx,
      ['items', index, 'target'],
      'promotionSlot、width 与 height 仅适用于 target=promotion'
    )
  }
}

function refineItem(item: MediaItemInput, index: number, ctx: z.RefinementCtx): void {
  refineSlot(item, index, ctx)
  refinePromotion(item, index, ctx)
  const ext = extOf(item.filePath)
  if (isVideoTarget(item.target)) {
    if (ext !== 'mp4') addIssue(ctx, ['items', index, 'filePath'], '视频目标仅支持 .mp4 扩展名')
    return
  }
  if (ext !== 'png' && ext !== 'jpg' && ext !== 'jpeg') {
    addIssue(ctx, ['items', index, 'filePath'], '图片目标仅支持 .png、.jpg 或 .jpeg 扩展名')
  }
}

function targetLabelOf(item: {
  readonly target: MediaTarget
  readonly slotId?: number
  readonly promotionSlot?: AllowedPromotionSlot
}): string {
  if (item.target === 'channel' && item.slotId !== undefined) return `channel#${item.slotId}`
  if (item.target === 'promotion' && item.promotionSlot) return `promotion:${item.promotionSlot}`
  return item.target
}

function formatByteSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

function formatApprovalMediaArgs(
  args: { readonly promoDir?: string },
  prepared: PreparedMediaUpload
): ApprovalArgs {
  const lines = prepared.items.map((item) => {
    const label = targetLabelOf(item)
    const dims = `${item.width}x${item.height}`
    const dur = item.durationSec !== undefined ? `, ${item.durationSec.toFixed(1)}s` : ''
    return `[${label}] ${item.filePath} (${dims}${dur}, ${formatByteSize(item.bytes.byteLength)})`
  })
  return [
    {
      key: 'uploadSource',
      value: args.promoDir ? `宣传图目录 (${args.promoDir})` : '自定义文件列表 (items)'
    },
    { key: 'uploadCount', value: `${prepared.items.length} 个文件` },
    { key: 'uploadFiles', value: lines.join('\n') }
  ]
}

async function dispatchSingleUpload(
  item: ValidatedMediaItem,
  ctx: ToolContext
): Promise<Result<UploadedMediaResult>> {
  const base = {
    target: item.target,
    filePath: item.filePath,
    fileName: item.fileName,
    width: item.width,
    height: item.height,
    size: item.bytes.byteLength,
    ...(item.slotId !== undefined ? { slotId: item.slotId } : {}),
    ...(item.promotionSlot !== undefined ? { promotionSlot: item.promotionSlot } : {}),
    ...(item.durationSec !== undefined ? { durationSec: item.durationSec } : {})
  }
  if (item.target === 'promotion') {
    const res = await ctx.call('promotion:upload-image', {
      bytes: item.bytes,
      fileName: item.fileName,
      width: item.width,
      height: item.height
    })
    return isOk(res) ? ok({ ...base, url: res.value.url }) : res
  }
  if (item.target === 'review_activity_image' || item.target === 'review_activity_video') {
    const kind = item.target === 'review_activity_image' ? 'image' : 'video'
    const res = await ctx.call('review-activity:upload-data', {
      kind,
      bytes: item.bytes,
      fileName: item.fileName
    })
    return isOk(res)
      ? ok({ ...base, uploadId: res.value.uploadId, previewUrl: res.value.previewUrl })
      : res
  }
  return dispatchEditorUpload(item, base, ctx)
}

async function dispatchEditorUpload(
  item: ValidatedMediaItem,
  base: UploadedMediaResult,
  ctx: ToolContext
): Promise<Result<UploadedMediaResult>> {
  if (item.target === 'video') {
    const res = await ctx.call('editor:upload-video-data', {
      bytes: item.bytes,
      fileName: item.fileName
    })
    if (!isOk(res)) return res
    if (res.value.status === 'rejected') {
      return fail('invalid', `视频校验未通过：${res.value.problem}`, {
        code: 'media_video_invalid',
        params: { reason: res.value.problem }
      })
    }
    return ok({ ...base, uploadId: res.value.upload.uploadId })
  }
  if (item.target === 'proof' || item.target === 'rich') {
    const res = await ctx.call('editor:upload-file-data', {
      kind: item.target,
      bytes: item.bytes,
      fileName: item.fileName,
      priType: null,
      subType: null,
      lobbySync: false
    })
    return isOk(res)
      ? ok({ ...base, uploadId: res.value.uploadId, previewUrl: res.value.previewUrl })
      : res
  }
  const res = await ctx.call('editor:upload-image', {
    bytes: item.bytes,
    fileName: item.fileName,
    width: item.width,
    height: item.height
  })
  return isOk(res)
    ? ok({ ...base, uploadId: res.value.uploadId, previewUrl: res.value.previewUrl })
    : res
}

function buildPartialFailure(info: {
  readonly succeeded: readonly UploadedMediaResult[]
  readonly failed: ValidatedMediaItem
  readonly failure: Failure
  readonly remaining: readonly ValidatedMediaItem[]
}): Failure {
  const { succeeded, failed, failure, remaining } = info
  const okLines = succeeded.map((r) => {
    const token = r.uploadId ? `uploadId=${r.uploadId}` : `url=${r.url ?? ''}`
    return `- [${targetLabelOf(r)}] ${r.filePath} -> ${token}`
  })
  const remLines = remaining.map((r) => `- [${targetLabelOf(r)}] ${r.filePath}`)
  const msg = [
    `批量上传在第 ${succeeded.length + 1} 项失败（不自动重试）：`,
    `已成功 (${succeeded.length} 项)：`,
    ...okLines,
    `失败项 (#${succeeded.length + 1})：[${targetLabelOf(failed)}] ${failed.filePath} -> ${failure.message}`,
    ...(remLines.length > 0 ? [`未尝试 (${remLines.length} 项)：`, ...remLines] : [])
  ].join('\n')
  return fail(failure.kind, msg, {
    code: 'media_upload_partial_failure',
    params: {
      succeeded: String(succeeded.length),
      failedIndex: String(succeeded.length + 1),
      remaining: String(remaining.length)
    }
  })
}

function collectEditorPatch(results: readonly UploadedMediaResult[]): EditorFormPatch {
  const channels: Record<string, { readonly kind: 'upload'; readonly uploadId: string }> = {}
  const videoObj: Record<string, { readonly kind: 'upload'; readonly uploadId: string }> = {}
  const patch: Record<string, unknown> = {}
  for (const r of results) {
    if (!r.uploadId) continue
    if (r.target === 'channel' && r.slotId !== undefined) {
      channels[String(r.slotId)] = { kind: 'upload', uploadId: r.uploadId }
    } else if (r.target === 'banner' || r.target === 'proof') {
      patch[r.target] = { kind: 'upload', uploadId: r.uploadId }
    } else if (r.target === 'video') {
      videoObj['video'] = { kind: 'upload', uploadId: r.uploadId }
    } else if (r.target === 'video_cover') {
      videoObj['cover'] = { kind: 'upload', uploadId: r.uploadId }
    } else if (r.target === 'achievement_bg') {
      patch['lobby'] = { achievement: { background: { kind: 'upload', uploadId: r.uploadId } } }
    }
  }
  if (Object.keys(channels).length > 0) patch['channels'] = channels
  if (Object.keys(videoObj).length > 0) patch['video'] = videoObj
  return patch as EditorFormPatch
}

function buildMediaSuccessPayload(results: readonly UploadedMediaResult[]) {
  const richImages = results
    .filter((r) => r.target === 'rich' && r.uploadId)
    .map((r) => ({
      filePath: r.filePath,
      uploadId: r.uploadId ?? '',
      previewUrl: r.previewUrl ?? ''
    }))
  const promotionUrls = results
    .filter((r) => r.target === 'promotion' && r.url)
    .map((r) => ({ promotionSlot: r.promotionSlot, filePath: r.filePath, url: r.url ?? '' }))
  const reviewImageIds = results
    .filter((r) => r.target === 'review_activity_image' && r.uploadId)
    .map((r) => r.uploadId ?? '')
  const reviewVideoId =
    results.find((r) => r.target === 'review_activity_video' && r.uploadId)?.uploadId ?? null
  return {
    results,
    editorFormPatch: collectEditorPatch(results),
    ...(richImages.length > 0 ? { richImages } : {}),
    ...(promotionUrls.length > 0 ? { promotionUrls } : {}),
    ...(reviewImageIds.length > 0 || reviewVideoId !== null
      ? { reviewActivity: { imageIds: reviewImageIds, videoId: reviewVideoId } }
      : {})
  }
}

export const platformUploadMedia = defineTool({
  name: 'platform_upload_media',
  group: 'platform',
  risk: 'platform',
  title: '上传平台媒体文件',
  description: `从本机绝对路径校验并上传单张或批量（最多 10 项、单批总计不超过 100 MB）平台图片/视频，返回可直接写入 platform_editor_save.form 的 editorFormPatch（含 channels/banner/video/proof/lobby.achievement.background）、richImages、promotionUrls 与 reviewActivity ID。支持传 items 或 promoDir（自动映射 cover.png→槽位 5、slide-01..03.png→槽位 1001..1003）。确认弹窗前自动校验符号链接、文件魔数、视频编码/比例/时长与槽位精确像素尺寸。${CONFIRM}`,
  input: {
    items: z
      .array(mediaItemSchema)
      .min(1)
      .max(10)
      .optional()
      .describe('待上传媒体列表（1~10 项）；与 promoDir 二选一'),
    promoDir: localAbsPathSchema
      .optional()
      .describe('宣传图目录绝对路径（自动映射 cover.png 与 slide-01..03.png）；与 items 二选一'),
    subType: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe('可选次类别 ID，传入时自动按 specialChannels 校验槽位是否允许')
  },
  refine(args, ctx) {
    if (Boolean(args.items) === Boolean(args.promoDir)) {
      addIssue(ctx, ['items'], 'items 与 promoDir 必须且只能二选一提供')
      return
    }
    args.items?.forEach((item, index) => refineItem(item, index, ctx))
  },
  preflight: (args, ctx) => validateLocalMediaItems(args, ctx),
  formatApprovalArgs: formatApprovalMediaArgs,
  async run(_args, ctx, prepared) {
    const succeeded: UploadedMediaResult[] = []
    for (let i = 0; i < prepared.items.length; i += 1) {
      const item = prepared.items[i]
      if (!item) continue
      const res = await dispatchSingleUpload(item, ctx)
      if (!isOk(res)) {
        if (succeeded.length === 0) return res
        return buildPartialFailure({
          succeeded,
          failed: item,
          failure: res,
          remaining: prepared.items.slice(i + 1)
        })
      }
      succeeded.push(res.value)
    }
    return ok(buildMediaSuccessPayload(succeeded))
  }
})
