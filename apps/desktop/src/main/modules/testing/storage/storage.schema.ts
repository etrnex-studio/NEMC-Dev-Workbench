/** 项目测试数据位置的 IPC 输入校验。 */
import { z } from 'zod'
import { projectId } from '../testing.schema'

export const projectSchema = z.object({ projectId }).strict()
export const projectCleanSchema = z
  .object({ projectId, target: z.enum(['logs', 'saves']) })
  .strict()
