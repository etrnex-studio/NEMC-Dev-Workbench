import { z } from 'zod'
import { componentId, idFilter, platformId, uploadId } from '../../../shared/platform-ids.schema'

const itemId = componentId
const id = platformId
const text = (max: number) => z.string().max(max)
// 富文本由主进程按编辑器白名单校验，这里只限总长
const richHtml = z.string().max(1_000_000)
const page = { start: z.number().int().min(0).max(100_000), span: z.number().int().min(1).max(100) }
const platform = z.enum(['pc', 'pe'])
const mode = z.enum(['apply', 'auction'])
const category = z.enum(['comp', 'multi', 'pe', 'pe_multi'])

export const idSchema = z.object({ id }).strict()
export const typeSchema = z.object({ type: text(64).min(1) }).strict()
export const answerSchema = z.object({ type: text(64).min(1), agree: z.boolean() }).strict()

export const eligibilitySchema = z
  .object({ target: z.enum(['pc', 'pe', 'hot_item']), mode })
  .strict()

export const contentSearchSchema = z
  .object({ ...page, category, keyword: text(100), specialPromotion: z.boolean() })
  .strict()

export const imageUploadSchema = z
  .object({
    bytes: z.instanceof(Uint8Array).refine((b) => b.byteLength <= 10 * 1024 * 1024),
    fileName: z.string().trim().min(1).max(200),
    width: z.number().int().min(1).max(4096),
    height: z.number().int().min(1).max(4096)
  })
  .strict()

const applicationInput = z
  .object({
    positionId: id,
    weekStart: z.number().int().min(0),
    itemId,
    itemCategory: category,
    imageUrl: z.url().max(2048),
    pushTitle: text(15).optional(),
    pushContent: text(50).optional(),
    activity: richHtml.optional(),
    feature: richHtml.optional(),
    update: richHtml.optional(),
    extra: text(1000),
    specialPromotion: z.boolean(),
    bid: z.number().int().min(1).max(10_000_000).optional()
  })
  .strict()

const hotItemInput = z
  .object({
    kind: z.enum(['newGame', 'activity']),
    weekStart: z.number().int().min(0),
    itemId,
    feature: richHtml,
    update: richHtml,
    extra: text(1000)
  })
  .strict()
  // 新服填写特色情况，近期活动填写更新内容
  .refine((v) => (v.kind === 'newGame' ? v.feature : v.update).trim().length > 0)

export const submitSchema = z
  .object({ input: applicationInput, confirmRepeat: z.boolean() })
  .strict()
export const updateSchema = z.object({ id, input: applicationInput }).strict()
export const submitHotItemSchema = z
  .object({ input: hotItemInput, confirmRepeat: z.boolean() })
  .strict()
export const updateHotItemSchema = z.object({ id, input: hotItemInput }).strict()

export const positionApplicationsSchema = z
  .object({ ...page, positionId: id, weekStart: z.number().int().min(0) })
  .strict()

export const myApplicationsSchema = z.object({ ...page, platform, mode }).strict()

export const templatesSchema = z.object({ platform }).strict()

const month = z.string().regex(/^\d{4}-\d{2}$/)
export const auctionHistorySchema = z
  .object({
    ...page,
    positionId: id,
    query: z
      .object({
        fromMonth: month.optional(),
        toMonth: month.optional(),
        minBid: z.number().int().min(0).optional(),
        maxBid: z.number().int().min(0).optional()
      })
      .strict()
  })
  .strict()

export const amountSchema = z.object({ amount: z.number().int().min(1).max(1_000_000) }).strict()

export const invoiceSchema = z
  .object({
    id,
    invoice: z
      .object({
        titleType: z.enum(['individual', 'company']),
        kind: z.enum(['ordinary', 'special']),
        title: text(100).min(1),
        taxpayerId: text(50),
        receiver: text(50).min(1),
        receiverPhone: text(30).min(1),
        receiverAddress: text(200).min(1),
        company: z
          .object({ address: text(200), phone: text(30), bankAccount: text(50), bank: text(100) })
          .strict()
          .optional()
      })
      .strict()
  })
  .strict()

export const flashSaleItemSchema = z.object({ itemId }).strict()

export const flashSaleApplySchema = z
  .object({
    itemId,
    date: z.string().regex(/^\d{8}$/),
    quantity: z.number().int().min(1000).max(10_000).multipleOf(1000)
  })
  .strict()

export const batchGiftOrdersSchema = z
  .object({
    ...page,
    query: z
      .object({
        orderId: idFilter.optional(),
        status: z.enum(['created', 'paying', 'delivering', 'completed', 'closed']).optional(),
        from: z.number().int().min(0).optional(),
        to: z.number().int().min(0).optional()
      })
      .strict()
  })
  .strict()

export const payCodeSchema = z.object({ id, code: z.string().regex(/^\d{6}$/) }).strict()

// 活动：折扣活动的分组与审核活动的模块
export const groupSchema = z.object({ activityId: id, moduleId: id }).strict()

export const discountJoinSchema = z
  .object({
    activityId: id,
    moduleId: id,
    itemIds: z.array(itemId).min(1).max(10),
    discount: z.number().int().min(1).max(100),
    partitionId: idFilter,
    intro: z.string().max(200)
  })
  .strict()

export const discountCancelSchema = z.object({ activityId: id, itemId }).strict()

export const reviewListSchema = z
  .object({ start: z.number().int().min(0), span: z.number().int().min(1).max(50) })
  .strict()

export const reviewJoinSchema = z
  .object({
    activityId: id,
    moduleId: id,
    itemId,
    // 富文本由主进程按编辑器白名单校验，这里只限总长
    introHtml: z.string().min(1).max(1_000_000),
    imageIds: z.array(uploadId).max(3),
    videoId: uploadId.nullable()
  })
  .strict()

export const uploadKindSchema = z.object({ kind: z.enum(['image', 'video']) }).strict()

export const uploadDataSchema = z
  .object({
    kind: z.enum(['image', 'video']),
    bytes: z.instanceof(Uint8Array).refine((b) => b.byteLength <= 50 * 1024 * 1024),
    fileName: z.string().trim().min(1).max(200)
  })
  .strict()
