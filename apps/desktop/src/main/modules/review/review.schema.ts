/** review 的 IPC 输入与上次结果文件（last.json）的校验。 */
import { PROJECT_ID } from '@workbench/workspace-core'
import { z } from 'zod'
import { REVIEW_STAGES, type ReviewResult, type ReviewStage } from '../../../shared/dto/review'

const projectId = z.string().regex(PROJECT_ID)

export const projectSchema = z.object({ projectId }).strict()

export const openFileSchema = z
  .object({
    projectId,
    projectFile: z.string().min(1).max(1024),
    line: z.number().int().min(1).nullable()
  })
  .strict()

const stage = z.enum(REVIEW_STAGES as readonly [ReviewStage, ...ReviewStage[]])
const count = z.number().int().min(0)
const optionalText = z.string().nullable()

const findingSchema = z.object({
  rule: z.string(),
  stage,
  severity: z.enum(['error', 'warning']),
  code: z.number().int().nullable(),
  file: optionalText,
  projectFile: optionalText,
  line: z.number().int().nullable(),
  column: z.number().int().nullable(),
  params: z.record(z.string(), z.union([z.string(), z.number()])),
  gap: optionalText
})

const pythonSchema = z.object({
  state: z.enum(['ran', 'partial', 'skipped']),
  reason: z
    .enum(['no_python', 'no_pylint', 'no_sdk', 'no_scripts', 'lint_failed', 'timeout', 'failed'])
    .nullable(),
  pythonVersion: optionalText,
  pylintVersion: optionalText,
  astroidVersion: optionalText.optional(),
  expectedPylintVersion: optionalText.optional(),
  expectedAstroidVersion: optionalText.optional(),
  versionMismatch: z.boolean().optional(),
  sdkVersion: optionalText,
  files: count
})

/** 上次结果；不认识的内容按没有结果处理。 */
export const resultSchema: z.ZodType<ReviewResult> = z.object({
  projectId,
  finishedAt: z.number(),
  durationMs: z.number(),
  recognized: z.object({ behavior: count, resource: count, world: z.boolean() }),
  files: count,
  bytes: count,
  python: pythonSchema,
  findings: z.array(findingSchema),
  firstFailing: stage.nullable()
})
