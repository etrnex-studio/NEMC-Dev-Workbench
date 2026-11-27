import { z } from 'zod'
import { platformId } from '../webapp.schema'

export const text = (max: number) => z.string().max(max)
// 富文本由主进程按编辑器白名单校验，这里只限总长
export const richHtml = z.string().min(1).max(8_000_000)
export const page = {
  start: z.number().int().min(0).max(100_000),
  span: z.number().int().min(1).max(100)
}
export const sort = <K extends readonly [string, ...string[]]>(keys: K) =>
  z
    .object({ key: z.enum(keys), order: z.enum(['ASC', 'DESC']) })
    .strict()
    .optional()
export const ms = z.number().int().min(0)
// 图片地址：平台 CDN 的 https 地址，演示账号为 data:image
export const imageUrl = z
  .string()
  .max(2_000_000)
  .refine((u) => u === '' || u.startsWith('https://') || u.startsWith('data:image/'))

/** 整合包、联机大厅、个性化皮肤的 ID（演示数据不是纯数字，按通用平台 ID 校验）。 */
export const idSchema = z.object({ id: platformId }).strict()

export const imageUploadSchema = z
  .object({
    bytes: z.instanceof(Uint8Array).refine((b) => b.byteLength <= 10 * 1024 * 1024),
    fileName: z.string().trim().min(1).max(200),
    width: z.number().int().min(1).max(4096),
    height: z.number().int().min(1).max(4096)
  })
  .strict()

export const videoDataSchema = z
  .object({
    bytes: z.instanceof(Uint8Array).refine((b) => b.byteLength <= 50 * 1024 * 1024),
    fileName: z.string().trim().min(1).max(200)
  })
  .strict()
