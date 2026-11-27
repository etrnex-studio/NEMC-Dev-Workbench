import { z } from 'zod'
import { platformId as id } from '../../webapp.schema'
import { imageUrl, ms, page, richHtml, sort, text } from '../resources.schema'

export const comboListSchema = z
  .object({
    ...page,
    keyword: text(100),
    statuses: z.array(text(32)).max(10),
    sort: sort(['name', 'createdAt', 'reviewAppliedAt', 'status'] as const)
  })
  .strict()

export const comboDetailSchema = z.object({ id, inviteToken: text(256).optional() }).strict()

export const peItemsSchema = z
  .object({ ...page, keyword: text(100), types: z.array(z.number().int().min(0).max(99)).max(10) })
  .strict()

export const coreInfoSchema = z.object({ itemId: id }).strict()

const discount = z.number().int().min(50).max(100)

// 整合包规则：资源 2–20 个且恰有一个核心模组，折扣 50–100（docs/internal/platform/features/pe-resources.md 一 §5）
const comboInput = z
  .object({
    name: text(100).trim().min(1),
    defaultDiscount: discount,
    timeLimitDiscounts: z
      .array(z.object({ percent: discount, beginAt: ms, endAt: ms }).strict())
      .max(50),
    items: z
      .array(z.object({ id, core: z.boolean() }).strict())
      .min(2)
      .max(20)
      .refine((items) => items.filter((i) => i.core).length === 1),
    infoHtml: richHtml,
    updateSummary: text(200),
    images: z
      .array(
        z
          .object({
            channelId: z.number().int(),
            url: imageUrl,
            required: z.boolean(),
            version: text(32)
          })
          .strict()
      )
      .max(30),
    video: z
      .object({ url: text(2048).min(1), size: z.number().min(0), coverUrl: imageUrl })
      .strict()
      .nullable(),
    weakOffline: z.boolean(),
    weakOfflineReason: text(500)
  })
  .strict()

export const comboCreateSchema = z.object({ input: comboInput }).strict()
export const comboUpdateSchema = z.object({ id, input: comboInput }).strict()

export const comboApplyReviewSchema = z
  .object({ id, text: text(500), confirmQueue: z.boolean() })
  .strict()

export const comboActSchema = z
  .object({
    id,
    action: z.enum([
      'cancel_review',
      'self_test',
      'cancel_self_test',
      'urgent',
      'online',
      'appoint_online'
    ]),
    reason: text(500).optional(),
    appointAt: ms.nullable().optional()
  })
  .strict()

export const comboExemptSchema = z.object({ id, reason: text(500).trim().min(1) }).strict()
export const ownerUnionSchema = z
  .object({ id, action: z.enum(['lock_edit', 'open_edit', 'final_confirm']) })
  .strict()
export const confirmUnionSchema = z.object({ id, token: text(256).min(1) }).strict()
export const partnerItemsSchema = z
  .object({
    id,
    token: text(256).min(1),
    add: z.array(id).max(20).optional(),
    remove: z.array(id).max(20).optional()
  })
  .strict()
  .refine((v) => (v.add ? !v.remove : Boolean(v.remove)))
