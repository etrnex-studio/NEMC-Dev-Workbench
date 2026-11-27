import { z } from 'zod'
import { componentId as id } from '../webapp.schema'

const text = (max: number) => z.string().max(max)
const start = z.number().int().min(0).max(100_000)
const span = z.number().int().min(1).max(100)
const type = z.number().int().min(0).max(99)

export const idSchema = z.object({ id }).strict()

const status = z.enum([
  'online',
  'accepted',
  'rejected',
  'reviewing',
  'preparing',
  'draft',
  'scheduled'
])
const sortKey = z.enum(['name', 'type', 'ratingLevel', 'createdAt', 'submittedAt', 'status'])

export const listSchema = z
  .object({
    start,
    span,
    keyword: text(100),
    statuses: z.array(status).max(10),
    types: z.array(type).max(20),
    playPlan: z.boolean().nullable(),
    sort: z
      .object({ key: sortKey, order: z.enum(['asc', 'desc']) })
      .strict()
      .nullable()
  })
  .strict()

export const countsSchema = z
  .object({ types: z.array(type).max(12), statuses: z.array(status).max(7) })
  .strict()

export const briefsSchema = z.object({ ids: z.array(id).max(30) }).strict()

export const candidatesSchema = z.object({ keyword: text(100), start, span }).strict()

const conflict = z
  .object({ mode: z.union([z.literal(1), z.literal(2)]), scopes: z.array(type).min(1).max(42) })
  .strict()

export const applyReviewSchema = z
  .object({
    id,
    input: z
      .object({ text: text(500), confirmQueue: z.boolean(), conflict: conflict.nullable() })
      .strict()
  })
  .strict()

export const selfTestSchema = z
  .object({ id, skipCheck: z.boolean(), confirmQueue: z.boolean() })
  .strict()

const reason = z.string().trim().min(1).max(2000)

export const reasonSchema = z.object({ id, reason }).strict()

export const exemptWeakOfflineSchema = z.object({ id, reason, syncPc: z.boolean() }).strict()

export const onlineSchema = z
  .object({
    id,
    input: z
      .object({
        at: z.number().int().min(0).nullable(),
        platform: z.enum(['pe', 'pc', 'all']).nullable()
      })
      .strict()
  })
  .strict()

const price = z.number().int().min(0).max(1_000_000)
const rank = z.number().int().min(-100).max(100)

export const changePriceSchema = z
  .object({
    id,
    change: z
      .object({
        priceType: z.enum(['diamond', 'point', 'customDiamond']),
        price,
        priceRank: rank.optional(),
        channelPrice: price.optional(),
        channelPriceRank: rank.optional()
      })
      .strict()
  })
  .strict()

const image = z.object({ name: text(200), url: z.url().max(2048) }).strict()

export const perfServiceSchema = z
  .object({
    id,
    input: z
      .object({
        action: z.enum(['apply', 'question', 'cancel']),
        feedback: text(800),
        images: z.array(image).max(5)
      })
      .strict()
      // 申请与追问必须填写问题描述
      .refine((v) => v.action === 'cancel' || v.feedback.trim().length > 0)
  })
  .strict()

const jsonObject = text(20_000).refine((value) => {
  if (!value.trim()) return true
  try {
    const parsed: unknown = JSON.parse(value)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
  } catch {
    return false
  }
})

export const lobbyConfigSchema = z
  .object({
    id,
    config: z.object({ selfTest: jsonObject, obt: jsonObject, note: reason }).strict()
  })
  .strict()

export const sortKeySchema = z
  .object({
    id,
    change: z
      .object({
        add: z.boolean(),
        env: z.enum(['selfTest', 'obt']),
        key: z.string().trim().min(1).max(100)
      })
      .strict()
  })
  .strict()

export const playPlanSchema = z
  .object({
    months: z.union([z.literal(6), z.literal(12), z.literal(36), z.literal(0)]),
    ids: z.array(id).min(1).max(200)
  })
  .strict()

export const depositSchema = z.object({ amount: z.number().positive().max(100_000) }).strict()
