/** 一次审查：打包到 <资源库>/tmp/review-<随机>/ → 解压 → 各阶段检查 → Python → 映射回项目路径；临时目录总会删除。 */
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fail, isOk, ok, type Failure, type Result } from '@workbench/shared'
import {
  firstFailing,
  mapFindings,
  readPackageTree,
  reviewPackage,
  sortFindings
} from '@workbench/workspace-core'
import type { ReviewProgress, ReviewResult } from '../../../shared/dto/review'
import { removeTemp } from '../../infra/fs-tree'
import type { ReviewDeps } from './review.ports'
import { runPython } from './review.python'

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

async function inDir(
  deps: ReviewDeps,
  ctx: RunContext,
  dir: string
): Promise<Result<Omit<ReviewResult, 'finishedAt' | 'durationMs'>>> {
  ctx.progress('package', null, null)
  const zip = join(dir, 'package.zip')
  const packaged = await deps.projects.packageForReview(ctx.projectId, zip, ctx.signal)
  if (ctx.signal.aborted) return cancelled()
  if (!isOk(packaged)) return packaged
  const unpacked = join(dir, 'unpacked')
  await mkdir(unpacked)
  const extracted = await deps.extract(zip, unpacked, ctx.signal)
  if (ctx.signal.aborted) return cancelled()
  if (!isOk(extracted)) return extracted
  if (ctx.signal.aborted) return cancelled()
  const tree = await readPackageTree(unpacked)
  const review = await reviewPackage(tree, packaged.value.type, (s) => ctx.progress(s, null, null))
  if (ctx.signal.aborted) return cancelled()
  ctx.progress('python', null, null)
  const python = await runPython(deps, {
    root: unpacked,
    review,
    signal: ctx.signal,
    onProgress: (ratio, detail) => ctx.progress('python', ratio, detail)
  })
  if (!isOk(python)) return python
  const all = [...review.findings, ...python.value.findings]
  const findings = sortFindings(mapFindings(all, packaged.value))
  const { files, bytes } = packaged.value
  return ok({
    projectId: ctx.projectId,
    recognized: review.recognized,
    files,
    bytes,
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
