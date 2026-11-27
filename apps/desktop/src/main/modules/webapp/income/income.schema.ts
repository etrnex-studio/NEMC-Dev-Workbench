import { z } from 'zod'
import { componentId, idFilter, platformId } from '../webapp.schema'

// 组件 ID 为纯数字；结算单、订单等其他 ID 只允许字母、数字、下划线与连字符
const id = platformId
const idFilterOptional = idFilter.optional()
const keyword = z.string().max(100).optional()
const start = z.number().int().min(0)
const span = z.number().int().min(1).max(50)
const order = z.enum(['ASC', 'DESC'])
const day = z.number().int().min(0)

const listFields = {
  start,
  span,
  sort: z
    .enum([
      'itemId',
      'itemName',
      'createdAt',
      'startedAt',
      'month',
      'watchTimes',
      'downloadTimes',
      'cpmValue',
      'income'
    ])
    .optional(),
  order: order.optional(),
  itemId: idFilterOptional,
  itemName: keyword,
  keyword
}

export const itemsSchema = z.object({ ...listFields, kind: z.enum(['pe', 'lobby']) }).strict()

export const advSchema = z.object(listFields).strict()

const target = { kind: z.enum(['pe', 'lobby']), itemId: componentId, from: day, to: day }

export const ordersSchema = z
  .object({
    ...target,
    refundStatus: z.union([z.literal(309), z.literal(310)]).optional(),
    orderId: idFilterOptional,
    playerId: idFilterOptional,
    nickname: keyword,
    productName: keyword
  })
  .strict()
  .refine((q) => q.to >= q.from)

export const exportSchema = z
  .object({ ...target, start })
  .strict()
  .refine((q) => q.to >= q.from)

export const orderEventsSchema = z.object({ itemId: componentId, orderId: id }).strict()

export const settlementsSchema = z.object({ start, span, order }).strict()

export const idSchema = z.object({ id }).strict()

export const applySchema = z.object({ id, invoiceIds: z.array(z.uuid()).max(5) }).strict()

// 填写后无法更改，要求整串为 8 到 20 位字母、数字或下划线
export const expressSchema = z.object({ id, expressId: z.string().regex(/^\w{8,20}$/) }).strict()

export const appealSchema = z
  .object({
    id,
    reason: z.enum(['abnormalFlow', 'wrongCard', 'bankChange']),
    detail: z.string().trim().min(8).max(2000)
  })
  .strict()
