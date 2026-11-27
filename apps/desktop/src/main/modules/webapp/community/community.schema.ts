import { z } from 'zod'
import {
  DEV_FEEDBACK_TYPES,
  REFUND_REASONS,
  type DevFeedbackType
} from '../../../../shared/dto/community'
import { platformId } from '../webapp.schema'

const id = platformId
const keyword = z.string().max(100)
const page = { start: z.number().int().min(0).max(100_000), span: z.number().int().min(1).max(100) }
const ymd = z.string().regex(/^\d{8}$/)
const dateRange = z.object({ from: ymd, to: ymd }).strict().nullable()
const order = z.enum(['asc', 'desc']).nullable()

export const idSchema = z.object({ id }).strict()

export const feedbackQuerySchema = z
  .object({
    ...page,
    keyword,
    types: z.array(z.number().int().min(0).max(6)).max(7),
    replyCount: z.number().int().min(0).max(2).nullable(),
    dateRange,
    techServer: z.boolean(),
    order
  })
  .strict()

export const refundQuerySchema = z
  .object({
    ...page,
    keyword,
    platform: z.enum(['pe', 'pc']).nullable(),
    reason: z
      .string()
      .refine((v) => REFUND_REASONS.some((r) => r.value === v))
      .nullable(),
    dateRange
  })
  .strict()

export const commentQuerySchema = z
  .object({
    ...page,
    keyword,
    tags: z.array(z.number().int().min(0).max(60)).max(7),
    replied: z.boolean().nullable(),
    dateRange,
    order
  })
  .strict()

export const exportSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('feedback'), query: feedbackQuerySchema }).strict(),
  z.object({ kind: z.literal('refund'), query: refundQuerySchema }).strict(),
  z.object({ kind: z.literal('comment'), query: commentQuerySchema }).strict()
])

/** 网页端限制：反馈回复最多 500 字，评论回复最多 100 字。 */
const reply = (max: number) => z.object({ id, content: z.string().trim().min(1).max(max) }).strict()
export const feedbackReplySchema = reply(500)
export const commentReplySchema = reply(100)

export const mailQuerySchema = z
  .object({
    ...page,
    unreadOnly: z.boolean(),
    type: z
      .enum([
        'issue_feedback',
        'system_notice',
        'review_notice',
        'important_notice',
        'income_notice'
      ])
      .nullable(),
    title: keyword
  })
  .strict()

export const mailIdsSchema = z.object({ ids: z.array(id).max(500) }).strict()

const feedbackId = platformId
const desc = z.string().trim().min(1).max(2000)

export const supportSubmitSchema = z
  .object({
    type: z.enum(Object.keys(DEV_FEEDBACK_TYPES) as [DevFeedbackType, ...DevFeedbackType[]]),
    functionKey: z.string().min(1).max(32),
    desc,
    contact: z.string().trim().max(100)
  })
  .strict()
  .refine((v) => DEV_FEEDBACK_TYPES[v.type].functions.some((f) => f.key === v.functionKey))

export const supportContinueSchema = z.object({ feedbackId, desc }).strict()
export const supportHistorySchema = z.object({ feedbackId }).strict()
