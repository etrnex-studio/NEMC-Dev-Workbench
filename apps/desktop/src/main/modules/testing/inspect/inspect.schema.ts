/**
 * 调试工具的 IPC 输入校验。JSON UI 的界面名与控件路径会拼进调试器命令：不允许空白、引号、反斜杠与 #
 * （调试器按类似命令行的规则拆分参数，# 之后视为注释），界面名也不能以 - 开头。
 */
import { z } from 'zod'
import { sourceId } from '../logs'
import { projectId } from '../testing.schema'

const jobId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)
const screen = z.string().regex(/^[^\s#"'\\-][^\s#"'\\]{0,255}$/)
const nodePath = z
  .string()
  .min(1)
  .max(1024)
  .regex(/^\/[^\s#"'\\]*$/)

export const sourceSchema = z.object({ sourceId }).strict()
export const executeSchema = z
  .object({ sourceId, code: z.string().min(1).max(100_000), side: z.enum(['client', 'server']) })
  .strict()
const mcdkArgs = z
  .record(z.string().min(1).max(64), z.unknown())
  .refine((r) => Object.keys(r).length <= 32)

export const mcdkCallSchema = z
  .object({
    sourceId,
    tool: z.string().regex(/^[A-Za-z][A-Za-z0-9_.:-]{0,63}$/),
    args: mcdkArgs
  })
  .strict()
export const screenshotSchema = z.object({ sourceId, args: mcdkArgs }).strict()
export const openSourceSchema = z
  .object({
    sourceId,
    file: z.string().min(1).max(1024),
    line: z.number().int().min(1).max(10_000_000)
  })
  .strict()
export const jsonUiScreenSchema = z.object({ sourceId, screen }).strict()
export const jsonUiNodeSchema = z.object({ sourceId, screen, path: nodePath }).strict()
export const perfStartSchema = z
  .object({ sourceId, seconds: z.number().int().min(1).max(300) })
  .strict()
export const jobSchema = z.object({ sourceId, jobId }).strict()
export const debugConfigSchema = z.object({ projectId }).strict()
