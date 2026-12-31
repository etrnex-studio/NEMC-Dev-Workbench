/**
 * python 阶段：经 Python 环境的隔离运行（与检测相同：-E、新建的空工作目录、PYLINTRC 与 PYLINTHOME 指向它）
 * 运行启动脚本；10 分钟超时，取消时结束进程。脚本检查没能完成时只跳过这一部分，其他阶段的结果照常保留。
 */
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fail, ok, type Result } from '@workbench/shared'
import {
  launcherConfig,
  pythonFindings,
  readLauncherOutput,
  type LauncherOutput,
  type PackageReview,
  type ReviewFinding
} from '@workbench/workspace-core'
import { PYLINT_CALIBRATION, type PythonEnvStatus } from '../../../shared/dto/python-env'
import type { ReviewPythonInfo } from '../../../shared/dto/review'
import { removeTemp } from '../../infra/fs-tree'
import type { ProcessResult } from '../../infra/process-runner'
import type { ReviewDeps } from './review.ports'

const TIMEOUT = 10 * 60_000
const PROGRESS = /^@@progress (\d+) (\d+) (-?\d+)$/

export interface PythonRun {
  readonly info: ReviewPythonInfo
  readonly findings: readonly ReviewFinding[]
}

export interface PythonInput {
  /** 解开上传包的目录。 */
  readonly root: string
  readonly review: PackageReview
  readonly signal: AbortSignal
  readonly onProgress: (ratio: number | null, detail: string | null) => void
}

type Plan =
  | { readonly run: false; readonly info: ReviewPythonInfo }
  | { readonly run: true; readonly lint: boolean; readonly info: ReviewPythonInfo }

type RunPlan = Plan & { readonly run: true }

const usable = (status: PythonEnvStatus, id: 'pylint' | 'sdk') => {
  const module = status.modules.find((m) => m.id === id)
  return module && (module.state === 'installed' || module.state === 'outdated') ? module : null
}

function isVersionMismatch(pylintVersion: string | null, astroidVersion: string | null): boolean {
  if (!pylintVersion) return false
  return (
    pylintVersion !== PYLINT_CALIBRATION.pylint ||
    (astroidVersion !== null && astroidVersion !== PYLINT_CALIBRATION.astroid)
  )
}

function baseInfoOf(status: PythonEnvStatus, files: number) {
  const pylint = usable(status, 'pylint')
  const sdk = usable(status, 'sdk')
  return {
    pylint,
    sdk,
    base: {
      pythonVersion: status.pythonVersion,
      pylintVersion: pylint?.version ?? null,
      astroidVersion: pylint?.astroidVersion ?? null,
      expectedPylintVersion: PYLINT_CALIBRATION.pylint,
      expectedAstroidVersion: PYLINT_CALIBRATION.astroid,
      sdkVersion: sdk?.version ?? null,
      files
    }
  }
}

/** 由 Python 环境的检测结果决定怎样运行：没有 2.7 时跳过，缺少 pylint 或存根时只做不需要它们的检查。 */
export function planOf(status: PythonEnvStatus, files: number): Plan {
  const { pylint, sdk, base } = baseInfoOf(status, files)
  if (files === 0) {
    return {
      run: false,
      info: { ...base, versionMismatch: false, state: 'skipped', reason: 'no_scripts' }
    }
  }
  // ready、incomplete 都已确认是 2.7
  if (status.state !== 'ready' && status.state !== 'incomplete') {
    return {
      run: false,
      info: { ...base, versionMismatch: false, state: 'skipped', reason: 'no_python' }
    }
  }
  const reason = !pylint ? 'no_pylint' : !sdk ? 'no_sdk' : null
  const state = reason ? 'partial' : 'ran'
  return {
    run: true,
    lint: !reason,
    info: {
      ...base,
      versionMismatch: isVersionMismatch(base.pylintVersion, base.astroidVersion),
      state,
      reason
    }
  }
}

const cancelled = (): Result<never> => fail('invalid', '已取消', { code: 'review_cancelled' })

/** 启动脚本没能完成：超时、解释器不见了，或脚本自身出错（输出无效也算）。 */
function skippedBy(plan: RunPlan, result: ProcessResult | null): PythonRun {
  const reason =
    result?.error === 'timeout' ? 'timeout' : result?.error === 'not_found' ? 'no_python' : 'failed'
  return {
    info: { ...plan.info, state: 'skipped', reason, versionMismatch: false },
    findings: []
  }
}

/** pylint 没能运行时的原因：缺少 pylint、缺少存根，或运行中出错。 */
export function lintReason(error: string | null): 'no_pylint' | 'no_sdk' | 'lint_failed' {
  if (!error) return 'lint_failed'
  if (/^ImportError: No module named (pylint|astroid)\b/.test(error)) return 'no_pylint'
  if (/^LauncherError: stub\b/.test(error)) return 'no_sdk'
  return 'lint_failed'
}

function infoOf(plan: RunPlan, output: LauncherOutput): ReviewPythonInfo {
  const pylintVersion = output.pylint ?? plan.info.pylintVersion
  const astroidVersion = output.astroid ?? plan.info.astroidVersion ?? null
  const info: ReviewPythonInfo = {
    ...plan.info,
    pythonVersion: output.python ?? plan.info.pythonVersion,
    pylintVersion,
    astroidVersion,
    expectedPylintVersion: PYLINT_CALIBRATION.pylint,
    expectedAstroidVersion: PYLINT_CALIBRATION.astroid,
    versionMismatch: isVersionMismatch(pylintVersion, astroidVersion)
  }
  if (output.lint.state !== 'failed') return info
  return { ...info, state: 'partial', reason: lintReason(output.lint.error) }
}

async function readOutput(file: string, files: number): Promise<LauncherOutput | null> {
  try {
    return readLauncherOutput(JSON.parse(await readFile(file, 'utf8')) as unknown, files)
  } catch {
    // 没有写出或内容损坏都按无效输出处理
    return null
  }
}

const tailOf = (text: string): string => text.trim().split(/\r?\n/).slice(-3).join(' | ')

async function execute(
  deps: ReviewDeps,
  input: PythonInput,
  plan: RunPlan
): Promise<Result<PythonRun>> {
  const work = await mkdtemp(join(tmpdir(), 'nw-review-'))
  try {
    const stubs = join(work, 'stubs')
    await mkdir(stubs)
    const configFile = join(work, 'config.json')
    const output = join(work, 'output.json')
    const { scripts, scope } = input.review
    const config = launcherConfig({
      root: input.root,
      scripts,
      roots: scope.roots,
      output,
      stubs,
      pylint: plan.lint
    })
    await writeFile(configFile, JSON.stringify(config))
    const onOutput = (line: string): void => {
      const match = PROGRESS.exec(line.trim())
      if (!match) return
      const [done, total, at] = [Number(match[1]), Number(match[2]), Number(match[3])]
      input.onProgress(total > 0 ? done / total : null, scripts[at] ?? null)
    }
    const result = await deps.python.runIsolated(['-B', deps.launcher, configFile], {
      timeoutMs: TIMEOUT,
      signal: input.signal,
      onOutput
    })
    if (input.signal.aborted) return cancelled()
    if (result.code !== 0) {
      deps.logger.warn(
        'review',
        `启动脚本没有完成（${result.error ?? result.code}）：${tailOf(result.stderr)}`
      )
      return ok(skippedBy(plan, result))
    }
    const parsed = await readOutput(output, scripts.length)
    if (!parsed) {
      deps.logger.warn('review', '启动脚本的输出无效，脚本检查已跳过')
      return ok(skippedBy(plan, null))
    }
    if (parsed.lint.state === 'failed')
      deps.logger.warn('review', `pylint 没有运行：${parsed.lint.error ?? ''}`)
    return ok({
      info: infoOf(plan, parsed),
      findings: pythonFindings({ scripts, scope, output: parsed })
    })
  } finally {
    if (!(await removeTemp(work))) deps.logger.warn('review', '临时目录没能删除，下次启动时清理')
  }
}

export async function runPython(deps: ReviewDeps, input: PythonInput): Promise<Result<PythonRun>> {
  const plan = planOf(await deps.python.status(), input.review.scripts.length)
  if (!plan.run) return ok({ info: plan.info, findings: [] })
  return execute(deps, input, plan)
}
