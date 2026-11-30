/** 日志窗口的 IPC 输入校验。 */
import { z } from 'zod'
import { STAMP_LOG_FILE } from '../testing.ids'
import { projectId } from '../testing.schema'

export const sourceId = z.string().min(1).max(128)
export const sourceIdSchema = z.object({ sourceId }).strict()
export const readSchema = z.object({ sourceId, since: z.number().int().min(0) }).strict()
export const waitSchema = z
  .object({
    sourceId,
    pattern: z.string().min(1).max(400),
    regex: z.boolean(),
    since: z.number().int().min(0).optional(),
    timeoutMs: z.number().int().min(100).max(60_000)
  })
  .strict()
export const projectSchema = z.object({ projectId }).strict()
/** 历史日志：<存档 ID>/<时间戳>.log。 */
export const historySchema = z
  .object({ projectId, file: z.string().regex(STAMP_LOG_FILE) })
  .strict()
export const openWindowSchema = z.object({ sourceId: sourceId.nullable() }).strict()
export const debugPanelSchema = z.object({ open: z.boolean() }).strict()
export const siderSchema = z
  .object({ collapsed: z.boolean(), resize: z.boolean().optional() })
  .strict()
export const pinSchema = z.object({ pinned: z.boolean() }).strict()
