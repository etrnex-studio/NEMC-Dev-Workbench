import { z } from 'zod'

// 成员标识是主进程生成的 HMAC 摘要（base64url 前 22 位），不是平台 ID
const key = z.string().regex(/^[A-Za-z0-9_-]{22}$/)
// 网页端成员昵称输入框最多 16 字
const nickname = z.string().trim().min(1).max(16)

export const pageSchema = z
  .object({ start: z.number().int().min(0).max(100_000), span: z.number().int().min(1).max(50) })
  .strict()

export const nicknameSchema = z.object({ nickname }).strict()
export const memberKeySchema = z.object({ key }).strict()
export const selfCoreSchema = z.object({ core: z.boolean() }).strict()
export const memberCoreSchema = z.object({ key, core: z.boolean() }).strict()
export const memberDeveloperSchema = z.object({ key, developer: z.boolean() }).strict()
export const memberBetaSchema = z.object({ key, enabled: z.boolean() }).strict()

export const memberPermissionsSchema = z
  .object({
    key,
    permissions: z
      .object({ develop: z.boolean(), online: z.boolean(), download: z.boolean() })
      .strict()
  })
  .strict()
