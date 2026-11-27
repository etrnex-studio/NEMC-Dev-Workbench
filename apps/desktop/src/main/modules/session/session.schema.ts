import { z } from 'zod'
import {
  ACCOUNT_ALIAS_MAX_LENGTH,
  COOKIE_HEADER_MAX_LENGTH,
  LOGIN_METHODS
} from '../../../shared/dto/accounts'

/** accounts.json 的一项：只有本地元数据，不含凭据；platformKey 是平台账号 ID 的哈希，用于去重。 */
const accountRecordSchema = z.object({
  id: z.uuid(),
  nickname: z.string().max(200),
  alias: z.string().max(ACCOUNT_ALIAS_MAX_LENGTH).nullable(),
  channel: z.enum(['domestic', 'overseas']),
  method: z.enum(LOGIN_METHODS),
  platformKey: z.string().regex(/^[0-9a-f]{64}$/),
  createdAt: z.number().int().nonnegative(),
  lastUsedAt: z.number().int().nonnegative(),
  /** 头像地址与开发者等级只用于账号列表展示，每次会话检查后更新。 */
  avatarUrl: z.string().max(4096).optional(),
  developerLevel: z.string().max(100).optional()
})

export const accountsFileSchema = z.object({
  version: z.literal(1),
  activeId: z.uuid().nullable(),
  accounts: z.array(accountRecordSchema).max(100)
})

export type AccountRecord = z.infer<typeof accountRecordSchema>
export type AccountsFile = z.infer<typeof accountsFileSchema>

export const emptyAccountsFile = (): AccountsFile => ({ version: 1, activeId: null, accounts: [] })

export const accountIdSchema = z.object({ id: z.uuid() }).strict()

export const renameSchema = z
  .object({ id: z.uuid(), alias: z.string().trim().max(ACCOUNT_ALIAS_MAX_LENGTH).nullable() })
  .strict()

export const cookieLoginSchema = z
  .object({ header: z.string().min(1).max(COOKIE_HEADER_MAX_LENGTH) })
  .strict()
