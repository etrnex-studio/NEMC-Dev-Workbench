/** 模拟审查的用例：按项目隔离并发，同一项目同时只运行一个，不同项目可并行审查。 */
import { stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative } from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { ReviewProgress, ReviewResult, ReviewState } from '../../../shared/dto/review'
import { sweepTemp } from '../../infra/fs-tree'
import type { ReviewDeps } from './review.ports'
import { lastResults } from './review.results'
import { runReview } from './review.run'

export interface ReviewService {
  state(projectId: string): Promise<ReviewState>
  start(projectId: string): Promise<Result<ReviewResult>>
  /** 只取消这个项目正在运行的审查。 */
  cancel(projectId: string): void
  /** 退出应用时结束正在运行的审查（连同 Python 子进程）。 */
  stopAll(): void
  /** 启动时删除上次运行中断留下的临时目录（资源库的 tmp/review-*、系统临时目录的 nw-review-*）。 */
  sweep(): Promise<void>
  openFile(input: {
    projectId: string
    projectFile: string
    line: number | null
  }): Promise<Result<null>>
}

interface Running {
  readonly projectId: string
  readonly controller: AbortController
  progress: ReviewProgress
}

/** 项目内的相对路径 → 绝对路径；越出项目目录的为 null。 */
export function insideProject(dir: string, file: string): string | null {
  const parts = file.split(/[\\/]+/).filter((p) => p && p !== '.')
  if (!parts.length || parts.includes('..') || parts.some((p) => p.includes(':'))) return null
  const full = join(dir, ...parts)
  const rel = relative(dir, full)
  return rel && !rel.startsWith('..') && !isAbsolute(rel) ? full : null
}

async function openFile(
  deps: ReviewDeps,
  input: { projectId: string; projectFile: string; line: number | null }
): Promise<Result<null>> {
  const dir = await deps.projects.dirOf(input.projectId)
  if (!isOk(dir)) return dir
  const full = insideProject(dir.value, input.projectFile)
  const info = full ? await stat(full).catch(() => null) : null
  if (!full || !info) {
    return fail('invalid', `项目里找不到 ${input.projectFile}`, {
      code: 'review_file_missing',
      params: { file: input.projectFile }
    })
  }
  if (!info.isDirectory()) return deps.openInEditor(dir.value, full, input.line ?? 1)
  await deps.openPath(full)
  return ok(null)
}

export function createReviewService(deps: ReviewDeps): ReviewService {
  const running = new Map<string, Running>()
  const results = lastResults(deps)

  async function start(projectId: string): Promise<Result<ReviewResult>> {
    if (running.has(projectId)) {
      return fail('invalid', '该项目已有一个审查正在进行', { code: 'review_busy' })
    }
    const current: Running = {
      projectId,
      controller: new AbortController(),
      progress: { projectId, stage: 'package', ratio: null, detail: null }
    }
    running.set(projectId, current)
    try {
      const result = await runReview(deps, {
        projectId,
        signal: current.controller.signal,
        progress: (stage, ratio, detail) => {
          current.progress = { projectId, stage, ratio, detail }
          deps.publish(current.progress)
        }
      })
      if (!isOk(result)) return result
      await results.write(result.value)
      deps.logger.info('review', `模拟审查完成（${result.value.findings.length} 条）`)
      return result
    } finally {
      if (running.get(projectId) === current) running.delete(projectId)
    }
  }

  return {
    async state(projectId) {
      const progress = running.get(projectId)?.progress ?? null
      return { running: progress, last: await results.read(projectId) }
    },
    start,
    cancel(projectId) {
      running.get(projectId)?.controller.abort()
    },
    stopAll() {
      for (const item of running.values()) item.controller.abort()
    },
    async sweep() {
      const tmp = await deps.tmpRoot()
      if (isOk(tmp)) await sweepTemp(tmp.value, 'review-')
      await sweepTemp(tmpdir(), 'nw-review-')
    },
    openFile: (input) => openFile(deps, input)
  }
}
