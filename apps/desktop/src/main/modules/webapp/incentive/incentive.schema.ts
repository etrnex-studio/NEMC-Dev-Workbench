import { z } from 'zod'
import { idFilter, platformId } from '../webapp.schema'

// 激励活动、推广券与演示作品的 ID 都不是纯数字，按通用平台 ID 校验
const id = platformId
const start = z.number().int().min(0).max(100_000)
const span = z.number().int().min(1).max(50)
const itemIds = z.array(id).min(1).max(50)

export const pageSchema = z.object({ start, span }).strict()
export const idSchema = z.object({ id }).strict()

export const activitiesSchema = z
  .object({ start, span, tag: z.literal([1, 2, 3, 4, 5, 6, 7]) })
  .strict()

export const validItemsSchema = z
  .object({ id, start, span, itemId: idFilter, itemName: z.string().max(64) })
  .strict()

export const submitItemsSchema = z
  .object({ id, action: z.enum(['add', 'remove']), itemIds })
  .strict()

export const candidatesSchema = z.object({ keyword: z.string().trim().min(1).max(50) }).strict()

// 推广券一次最多选择的数量没有公开上限，按 50 张限制请求体大小
export const useCouponSchema = z
  .object({ startAt: z.number().int().positive(), itemId: id, couponIds: itemIds })
  .strict()

export const joinCouponActivitySchema = z
  .object({ activityId: id, discount: z.number().min(0).max(100) })
  .strict()
