import { z } from 'zod'
import { platformId as id } from '../../webapp.schema'
import { imageUrl, ms, page, sort, text } from '../resources.schema'

const lobbyId = id

export const lobbyListSchema = z
  .object({ ...page, sort: sort(['name', 'onlineCount', 'totalCount'] as const) })
  .strict()
export const lobbySchema = z.object({ lobbyId }).strict()
export const goodsSchema = z.object({ lobbyId, goodsId: id }).strict()

const goodsUpload = z.object({ url: imageUrl.refine((u) => u !== ''), title: text(32) }).strict()

const goodsInput = z
  .object({
    name: text(16).trim().min(1),
    brief: text(30).trim().min(1),
    command: text(500).trim().min(1),
    price: z.number().int().min(0).max(99_999),
    priceType: text(32).min(1),
    purchaseLimit: z.number().int().min(-1),
    purchaseScenes: z.array(z.number().int().min(1).max(2)).min(1).max(2),
    groupId: id,
    chargeType: text(64).min(1),
    chargeDesc: text(500).trim().min(1),
    info: text(20_000).trim().min(1),
    cover: goodsUpload.nullable(),
    sliders: z.array(goodsUpload.nullable()).length(3)
  })
  .strict()

export const saveGoodsSchema = z
  .object({ lobbyId, goodsId: id.nullable(), input: goodsInput })
  .strict()
const goodsIds = z.array(id).min(1).max(200)
export const goodsActSchema = z
  .object({
    lobbyId,
    action: z.enum([
      'reviewing',
      'cancel_review',
      'online',
      'offline',
      'self_test',
      'cancel_self_test'
    ]),
    goodsIds
  })
  .strict()
export const goodsRemoveSchema = z.object({ lobbyId, goodsIds }).strict()
export const saveWindowSchema = z
  .object({
    lobbyId,
    edits: z
      .array(z.object({ goodsId: id, groupId: id, order: z.number().int().min(1) }).strict())
      .max(500),
    submit: z.boolean()
  })
  .strict()
export const scheduleWindowSchema = z.object({ lobbyId, at: ms.nullable() }).strict()
export const saveGroupsSchema = z
  .object({
    lobbyId,
    groups: z.array(z.object({ id: id.nullable(), name: text(16).trim().min(1) }).strict()).max(100)
  })
  .strict()
