import { z } from 'zod'
import { idFilter, platformId as id } from '../../webapp.schema'
import { imageUrl, ms, page, richHtml, sort, text } from '../resources.schema'

export const personaListSchema = z
  .object({
    ...page,
    id: idFilter,
    name: text(100),
    status: z.enum(['', 'online', 'accept', 'reviewing', 'init']),
    sort: sort(['id', 'name', 'recommended', 'createdAt', 'status'] as const)
  })
  .strict()
export const partsSchema = z.object({ ids: z.array(id).max(100) }).strict()
export const candidatesSchema = z.object({ prefix: text(50), subTypeId: z.number().int() }).strict()

const personaInput = z
  .object({
    name: text(100).trim().min(1),
    rarity: z.number().int().nullable(),
    priceType: text(32).min(1),
    price: z.number().min(0).max(1_000_000),
    chargeDesc: text(500).trim().min(1),
    recommended: z.boolean(),
    dyeing: text(32),
    descriptionHtml: richHtml,
    iconUrl: imageUrl.refine((u) => u !== ''),
    partIds: z.array(id).max(100),
    gameHost: text(256)
  })
  .strict()

export const personaSaveSchema = z.object({ id: id.nullable(), input: personaInput }).strict()
export const personaActSchema = z
  .object({
    id,
    action: z.enum(['online', 'appoint_online', 'apply_review', 'cancel_review', 'remind']),
    appointAt: ms.nullable().optional()
  })
  .strict()
