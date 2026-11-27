import { z } from 'zod'
import { componentId } from '../webapp.schema'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const range = z.object({ from: date, to: date }).strict()
const id = componentId
const itemIds = z.array(id).max(200)
const start = z.number().int().min(0).max(100_000)
const tab = z.enum(['pe', 'adv', 'lobby', 'dape'])
const metric = z.enum([
  'buys',
  'downloads',
  'diamonds',
  'points',
  'dau',
  'refundRate',
  'playtime',
  'follows',
  'shows',
  'fans',
  'wishlistAdds',
  'wishlistRemoves',
  'wishlistPurchases',
  'wishlistGifts'
])
const category = z.enum(['mod', 'map', 'texture', 'lobby'])

export const tabSchema = z.object({ tab }).strict()
export const daySchema = z.object({ tab, range, itemIds }).strict()
export const tabRangeSchema = z.object({ tab, range }).strict()
export const topSchema = z.object({ tab, metric, date }).strict()
export const pickSchema = z.object({ tab, keyword: z.string().max(100), start }).strict()
export const rangeItemsSchema = z.object({ range, itemIds }).strict()
export const dateSchema = z.object({ date }).strict()
export const rangeSchema = z.object({ range }).strict()
export const monthsSchema = z.object({ tab, range, date }).strict()
export const itemSchema = z.object({ itemId: id, range }).strict()

export const exportSchema = z.discriminatedUnion('page', [
  z.object({ page: z.literal('track'), tab, range, itemIds }).strict(),
  z.object({ page: z.enum(['wishlist', 'refunds']), range, itemIds }).strict(),
  z.object({ page: z.literal('summary'), range }).strict(),
  z.object({ page: z.literal('months'), tab, range, date }).strict(),
  z.object({ page: z.literal('item'), itemId: id, range, diamond: z.boolean() }).strict()
])

export const chartSchema = z.object({ board: z.enum(['free', 'paid']), category }).strict()
export const hotSchema = z.object({ category, start }).strict()
export const searchSchema = z.object({ start }).strict()
export const newBoardSchema = z.object({ category, date }).strict()
