/** 平台媒体上传的魔数与尺寸校验，以及 promoDir 目录展开。 */
import { lstat } from 'node:fs/promises'
import path from 'node:path'
import { PROMOTION_SLOTS, type EditorConsts, type PromotionSlotKey } from '@workbench/nemc-api'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import {
  imageMagicMime,
  parseImageHeader,
  probeMp4,
  videoProblem
} from '../../../../../shared/media-probe'
import type { ToolContext } from '../define'
import {
  assertNoSymlinkSegments,
  BATCH_MAX_BYTES,
  isSafeAbsPath,
  MB,
  readVerifiedFile,
  unsafePathFail
} from './platform-media-fs'

export { isSafeAbsPath }

const IMAGE_MAX = 10 * MB
const ACHIEVEMENT_BG_MAX = 2 * MB
const VIDEO_MAX = 50 * MB
const VIP_SLOT = 7

export const MEDIA_TARGETS = [
  'channel',
  'banner',
  'video_cover',
  'video',
  'proof',
  'rich',
  'achievement_bg',
  'promotion',
  'review_activity_image',
  'review_activity_video'
] as const

export type MediaTarget = (typeof MEDIA_TARGETS)[number]

export const PROMOTION_SLOT_KEYS = [
  'wonderfulWorld',
  'fansPlatform',
  'gameCenter',
  'popupWindow',
  'componentCenter',
  'resourceCenter',
  'peGame'
] as const satisfies readonly Exclude<PromotionSlotKey, 'hotItem'>[]

export type AllowedPromotionSlot = (typeof PROMOTION_SLOT_KEYS)[number]

export interface MediaItemInput {
  readonly target: MediaTarget
  readonly filePath: string
  readonly slotId?: number
  readonly promotionSlot?: AllowedPromotionSlot
  readonly width?: number
  readonly height?: number
}

export interface ValidatedMediaItem {
  readonly target: MediaTarget
  readonly filePath: string
  readonly fileName: string
  readonly slotId?: number
  readonly promotionSlot?: AllowedPromotionSlot
  readonly width: number
  readonly height: number
  readonly durationSec?: number
  readonly bytes: Uint8Array
}

export interface PreparedMediaUpload {
  readonly source: 'promoDir' | 'items'
  readonly items: readonly ValidatedMediaItem[]
}

const PROMO_FILES = [
  { fileName: 'cover.png', slotId: 5, required: true },
  { fileName: 'slide-01.png', slotId: 1001, required: true },
  { fileName: 'slide-02.png', slotId: 1002, required: false },
  { fileName: 'slide-03.png', slotId: 1003, required: false }
] as const

const FIXED_DIMENSIONS: Readonly<
  Partial<Record<MediaTarget, { readonly width: number; readonly height: number }>>
> = {
  banner: { width: 940, height: 450 },
  video_cover: { width: 992, height: 558 },
  achievement_bg: { width: 1000, height: 1625 }
}

export function extOf(filePath: string): string {
  return path.extname(filePath).slice(1).toLowerCase()
}

export const isVideoTarget = (target: MediaTarget): boolean =>
  target === 'video' || target === 'review_activity_video'

const slotDisallowedFail = (slotId: string, message: string) =>
  fail('invalid', message, { code: 'media_slot_disallowed', params: { slotId } })

function maxBytesFor(item: MediaItemInput): number {
  if (isVideoTarget(item.target)) return VIDEO_MAX
  if (item.target === 'achievement_bg') return ACHIEVEMENT_BG_MAX
  if (item.target === 'promotion' && item.promotionSlot) {
    return PROMOTION_SLOTS[item.promotionSlot].image?.maxBytes ?? IMAGE_MAX
  }
  return IMAGE_MAX
}

function validateVideoBytes(
  bytes: Uint8Array,
  filePath: string
): Result<{
  readonly width: number
  readonly height: number
  readonly durationSec: number
}> {
  if (extOf(filePath) !== 'mp4') {
    return fail('invalid', `视频文件扩展名必须为 .mp4：${filePath}`, {
      code: 'media_video_invalid',
      params: { reason: '扩展名必须为 .mp4' }
    })
  }
  const info = probeMp4(bytes)
  const problem = videoProblem(info)
  if (problem === 'codec')
    return fail('invalid', '视频需为 H.264 编码的 mp4', { code: 'video_codec' })
  if (problem === 'ratio') return fail('invalid', '视频画面需为 16:9', { code: 'video_ratio' })
  if (problem === 'duration') {
    return fail('invalid', '视频时长不能超过 90 秒', {
      code: 'media_video_invalid',
      params: { reason: '时长超过 90 秒' }
    })
  }
  if (problem === 'read' || !info) {
    return fail('invalid', '无法解析 MP4 视频文件', {
      code: 'media_video_invalid',
      params: { reason: '无法解析 MP4 盒头' }
    })
  }
  return ok({ width: info.width, height: info.height, durationSec: info.seconds })
}

function checkImageMimeAndExt(bytes: Uint8Array, filePath: string): Result<null> {
  const ext = extOf(filePath)
  const expectedMime =
    ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : null
  if (!expectedMime) return fail('invalid', '只支持 png、jpg、jpeg 图片', { code: 'image_type' })
  if (imageMagicMime(bytes) !== expectedMime) {
    return fail('invalid', `图片文件魔数与扩展名 .${ext} 不匹配：${filePath}`, {
      code: 'image_type'
    })
  }
  return ok(null)
}

function checkFixedSize(
  actual: { readonly width: number; readonly height: number },
  expected: { readonly width: number; readonly height: number },
  label: string
): Result<null> {
  if (actual.width === expected.width && actual.height === expected.height) return ok(null)
  return fail(
    'invalid',
    `${label} 要求尺寸 ${expected.width}×${expected.height}，实际为 ${actual.width}×${actual.height}`,
    {
      code: 'media_dimension_mismatch',
      params: {
        expected: `${expected.width}x${expected.height}`,
        actual: `${actual.width}x${actual.height}`
      }
    }
  )
}

function checkChannelSize(
  item: MediaItemInput,
  actual: { readonly width: number; readonly height: number },
  ctx: { readonly consts: EditorConsts; readonly subType?: number }
): Result<null> {
  const { consts, subType } = ctx
  const slotId = item.slotId
  if (slotId === undefined || slotId === VIP_SLOT) {
    return slotDisallowedFail(String(slotId ?? ''), `禁止或缺失的图片槽位：${String(slotId)}`)
  }
  if (subType !== undefined) {
    const allowed = consts.specialChannels[String(subType)]
    if (allowed?.length && !allowed.includes(slotId)) {
      return slotDisallowedFail(
        String(slotId),
        `当前次类别（${subType}）不允许使用图片槽位 ${slotId}`
      )
    }
  }
  const slot = consts.channels.find((c) => c.id === slotId)
  if (!slot) return slotDisallowedFail(String(slotId), `未知的图片槽位 ${slotId}`)
  if (slot.notEnabled) {
    return slotDisallowedFail(String(slotId), `图片槽位 ${slotId}（${slot.title}）暂未启用`)
  }
  return checkFixedSize(actual, slot, `槽位 ${slotId}（${slot.title}）`)
}

function checkPromotionSize(
  item: MediaItemInput,
  actual: { readonly width: number; readonly height: number }
): Result<null> {
  if (item.promotionSlot) {
    const spec = PROMOTION_SLOTS[item.promotionSlot].image
    if (spec) return checkFixedSize(actual, spec, `推广位 ${item.promotionSlot}`)
  }
  if (item.width !== undefined && item.height !== undefined) {
    return checkFixedSize(actual, { width: item.width, height: item.height }, '推广图')
  }
  return fail('invalid', 'promotion 目标须指定 promotionSlot 或 width 与 height', {
    code: 'invalid_request'
  })
}

function checkImageTargetDimensions(
  item: MediaItemInput,
  actual: { readonly width: number; readonly height: number },
  ctx: { readonly consts: EditorConsts | null; readonly subType?: number }
): Result<null> {
  if (item.target === 'channel') {
    if (!ctx.consts) return fail('internal', '缺少组件编辑上下文')
    return checkChannelSize(item, actual, { consts: ctx.consts, subType: ctx.subType })
  }
  if (item.target === 'promotion') return checkPromotionSize(item, actual)
  const fixed = FIXED_DIMENSIONS[item.target]
  return fixed ? checkFixedSize(actual, fixed, item.target) : ok(null)
}

async function validateSingleItem(
  item: MediaItemInput,
  ctx: {
    readonly consts: EditorConsts | null
    readonly remainingBatchBytes: number
    readonly subType?: number
  }
): Promise<Result<ValidatedMediaItem>> {
  const bytesRes = await readVerifiedFile(item.filePath, {
    maxBytes: maxBytesFor(item),
    remainingBatchBytes: ctx.remainingBatchBytes
  })
  if (!isOk(bytesRes)) return bytesRes
  const bytes = bytesRes.value
  const fileName = path.basename(item.filePath)
  if (isVideoTarget(item.target)) {
    const vid = validateVideoBytes(bytes, item.filePath)
    return isOk(vid) ? ok({ ...item, fileName, ...vid.value, bytes }) : vid
  }
  const mimeCheck = checkImageMimeAndExt(bytes, item.filePath)
  if (!isOk(mimeCheck)) return mimeCheck
  const dims = parseImageHeader(bytes)
  if (!dims) return fail('invalid', '图片格式不支持或尺寸无法解析', { code: 'bad_image' })
  const dimCheck = checkImageTargetDimensions(item, dims, {
    consts: ctx.consts,
    subType: ctx.subType
  })
  return isOk(dimCheck) ? ok({ ...item, fileName, ...dims, bytes }) : dimCheck
}

async function checkPromoDirEntry(
  promoDir: string,
  entry: (typeof PROMO_FILES)[number],
  allowedSlots: readonly number[] | undefined
): Promise<Result<MediaItemInput | null>> {
  const filePath = path.join(promoDir, entry.fileName)
  try {
    await lstat(filePath)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      if (!entry.required) return ok(null)
      return fail('invalid', `宣传图目录缺少必需文件：${entry.fileName}`, {
        code: 'media_promo_missing',
        params: { file: entry.fileName }
      })
    }
    return unsafePathFail(filePath, `无法检查宣传图文件：${filePath}`)
  }
  if (!entry.required && allowedSlots?.length && !allowedSlots.includes(entry.slotId)) {
    return slotDisallowedFail(String(entry.slotId), `当前次类别不允许使用图片槽位 ${entry.slotId}`)
  }
  return ok({ target: 'channel', filePath, slotId: entry.slotId })
}

async function expandPromoDir(
  promoDir: string,
  consts: EditorConsts,
  subType?: number
): Promise<Result<readonly MediaItemInput[]>> {
  const dirCheck = await assertNoSymlinkSegments(promoDir)
  if (!isOk(dirCheck)) return dirCheck
  if (!dirCheck.value.isDirectory()) {
    return unsafePathFail(promoDir, `promoDir 必须是普通目录：${promoDir}`)
  }
  const allowedSlots = subType !== undefined ? consts.specialChannels[String(subType)] : undefined
  const out: MediaItemInput[] = []
  for (const entry of PROMO_FILES) {
    const resolved = await checkPromoDirEntry(promoDir, entry, allowedSlots)
    if (!isOk(resolved)) return resolved
    if (resolved.value) out.push(resolved.value)
  }
  return ok(out)
}

export async function validateLocalMediaItems(
  args: {
    readonly items?: readonly MediaItemInput[]
    readonly promoDir?: string
    readonly subType?: number
  },
  ctx: ToolContext
): Promise<Result<PreparedMediaUpload>> {
  const needsConsts =
    Boolean(args.promoDir) || Boolean(args.items?.some((item) => item.target === 'channel'))
  let consts: EditorConsts | null = null
  if (needsConsts) {
    const ctxRes = await ctx.call('editor:context', null)
    if (!isOk(ctxRes)) return ctxRes
    consts = ctxRes.value.consts
  }
  const sourceItems =
    args.promoDir && consts
      ? await expandPromoDir(args.promoDir, consts, args.subType)
      : ok(args.items ?? [])
  if (!isOk(sourceItems)) return sourceItems
  const validated: ValidatedMediaItem[] = []
  let batchBytes = 0
  for (const item of sourceItems.value) {
    const res = await validateSingleItem(item, {
      consts,
      remainingBatchBytes: BATCH_MAX_BYTES - batchBytes,
      subType: args.subType
    })
    if (!isOk(res)) return res
    batchBytes += res.value.bytes.byteLength
    validated.push(res.value)
  }
  return ok({ source: args.promoDir ? 'promoDir' : 'items', items: validated })
}
