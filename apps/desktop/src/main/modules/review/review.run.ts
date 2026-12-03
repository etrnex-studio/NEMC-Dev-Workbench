/** 一次审查：经统一上传投影生成虚拟树 → 静态阶段检查 → 按需物化脚本跑 Python → 精确映射回项目路径。 */
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fail, isOk, ok, type Failure, type Result } from '@workbench/shared'
import {
  firstFailing,
  reviewPackage,
  sortFindings,
  type ProjectUploadPlan,
  type ReviewFinding
} from '@workbench/workspace-core'
import type { ReviewProgress, ReviewResult } from '../../../shared/dto/review'
import { removeTemp } from '../../infra/fs-tree'
import type { ReviewDeps } from './review.ports'
import { planOf, runPython, type PythonRun } from './review.python'

export interface RunContext {
  readonly projectId: string
  readonly signal: AbortSignal
  readonly progress: (
    stage: ReviewProgress['stage'],
    ratio: number | null,
    detail: string | null
  ) => void
}

const cancelled = (): Failure => fail('invalid', '已取消', { code: 'review_cancelled' })

const mapToProject = (
  findings: readonly ReviewFinding[],
  plan: ProjectUploadPlan
): ReviewFinding[] =>
  findings.map((f) => (f.file ? { ...f, projectFile: plan.projectPathOf(f.file) } : f))

async function runPythonStage(
  deps: ReviewDeps,
  ctx: RunContext,
  input: {
    readonly plan: ProjectUploadPlan
    readonly review: Awaited<ReturnType<typeof reviewPackage>>
    readonly dir: string
  }
): Promise<Result<PythonRun>> {
  const status = await deps.python.status()
  const pyPlan = planOf(status, input.review.scripts.length)
  if (!pyPlan.run) return ok({ info: pyPlan.info, findings: [] })
  const scriptsRoot = join(input.dir, 'scripts')
  await mkdir(scriptsRoot, { recursive: true })
  const pyFiles = [...input.review.scope.files].filter((p) => p.toLowerCase().endsWith('.py'))
  await input.plan.materializeFiles(scriptsRoot, pyFiles)
  if (ctx.signal.aborted) return cancelled()
  return runPython(deps, {
    root: scriptsRoot,
    review: input.review,
    signal: ctx.signal,
    onProgress: (ratio, detail) => ctx.progress('python', ratio, detail)
  })
}

async function inDir(
  deps: ReviewDeps,
  ctx: RunContext,
  dir: string
): Promise<Result<Omit<ReviewResult, 'finishedAt' | 'durationMs'>>> {
  ctx.progress('package', null, null)
  const planned = await deps.projects.prepareReviewPlan(ctx.projectId, ctx.signal)
  if (ctx.signal.aborted) return cancelled()
  if (!isOk(planned)) return planned
  const plan = planned.value
  const review = await reviewPackage(plan.toPackageTree(), plan.type, (s) =>
    ctx.progress(s, null, null)
  )
  if (ctx.signal.aborted) return cancelled()
  ctx.progress('python', null, null)
  const python = await runPythonStage(deps, ctx, { plan, review, dir })
  if (!isOk(python)) return python
  const findings = sortFindings(mapToProject([...review.findings, ...python.value.findings], plan))
  return ok({
    projectId: ctx.projectId,
    recognized: review.recognized,
    files: plan.files,
    bytes: plan.bytes,
    python: python.value.info,
    findings,
    firstFailing: firstFailing(findings)
  })
}

export async function runReview(deps: ReviewDeps, ctx: RunContext): Promise<Result<ReviewResult>> {
  const started = Date.now()
  const tmp = await deps.tmpRoot()
  if (!isOk(tmp)) return tmp
  const dir = join(tmp.value, `review-${randomUUID().slice(0, 8)}`)
  await mkdir(dir, { recursive: true })
  try {
    const done = await inDir(deps, ctx, dir)
    if (!isOk(done)) return done
    const finishedAt = Date.now()
    return ok({ ...done.value, finishedAt, durationMs: finishedAt - started })
  } finally {
    if (!(await removeTemp(dir))) deps.logger.warn('review', '临时目录没能删除，下次启动时清理')
  }
}
