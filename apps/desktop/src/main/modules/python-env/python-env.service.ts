/** Python 环境的检测、设置与模块安装（python-env.install.ts）；结果缓存，重新检测或改设置时刷新。 */
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { PythonEnvStatus, PythonModuleId } from '../../../shared/dto/python-env'
import type { ProcessResult } from '../../infra/process-runner'
import { tmpdir } from 'node:os'
import { sweepTemp } from '../../infra/fs-tree'
import { createPipInstaller, type PipDeps } from './python-env.install'
import { candidates, type LocateDeps } from './python-env.locate'
import { MODULES, pipOf, pylintModule, sdkModule, unknownModules } from './python-env.modules'
import {
  inWorkDir,
  isPython27,
  WORK_DIR_PREFIX,
  runIsolated,
  type IsolatedOptions,
  pipShowOf,
  pylintOf,
  pythonVersionOf,
  type Interpreter,
  type WorkDir
} from './python-env.probe'

export interface PythonEnvDeps extends LocateDeps, PipDeps {
  /** 设置中手动指定的解释器。 */
  readonly customPath: { get(): Promise<string | null>; set(path: string | null): Promise<void> }
  /** 经系统对话框选择 python.exe。 */
  readonly choose: () => Promise<Result<string>>
}

export interface PythonEnvService {
  /** 上次检测的结果；还没有检测过，或结果所指的文件已不存在时重新检测。 */
  status(): Promise<PythonEnvStatus>
  detect(): Promise<PythonEnvStatus>
  /** 选择的不是可以运行的 Python 2.7 时拒绝，不保存。 */
  choosePath(): Promise<Result<PythonEnvStatus>>
  resetPath(): Promise<PythonEnvStatus>
  /** 用检测到的 Python 2.7 的 pip 安装模块，结束后重新检测。 */
  install(module: PythonModuleId): Promise<Result<PythonEnvStatus>>
  /** 用 Python 自带的 ensurepip 安装 pip。 */
  ensurePip(): Promise<Result<PythonEnvStatus>>
  cancelInstall(): void
  /** 启动时删除上次运行中断留下的临时工作目录（系统临时目录的 nw-python-*）。 */
  sweep(): Promise<void>
  /**
   * 用检测到的 Python 2.7 隔离运行（见 runIsolated），供模拟审查运行启动脚本；
   * 没有可用的 2.7 时不运行，结果的 error 为 not_found。
   */
  runIsolated(args: readonly string[], options: IsolatedOptions): Promise<ProcessResult>
}

/** 是 Python 2.7（可用或只缺少模块）时的解释器。 */
const python27Of = (status: PythonEnvStatus): string | null =>
  status.state === 'ready' || status.state === 'incomplete' ? status.path : null

function base(customPath: string | null): PythonEnvStatus {
  return {
    state: 'missing',
    path: null,
    source: null,
    pythonVersion: null,
    pip: null,
    modules: unknownModules(),
    customPath
  }
}

type Found = PythonEnvStatus & { readonly path: string }

/** 解释器已确认是 2.7：两个模块同时探测（同一个空目录，都不写入）。 */
async function withModules(py: Interpreter, found: Found): Promise<PythonEnvStatus> {
  const [pylint, sdk] = await Promise.all([pylintOf(py), pipShowOf(py, MODULES.sdk.name)])
  const modules = [pylintModule(pylint), sdkModule(sdk)]
  const complete = modules.every((m) => m.state === 'installed' || m.state === 'outdated')
  return { ...found, state: complete ? 'ready' : 'incomplete', pip: pipOf(sdk), modules }
}

async function custom(deps: PythonEnvDeps, dir: WorkDir, path: string): Promise<PythonEnvStatus> {
  const py = { run: deps.run, path, dir }
  const pythonVersion = await pythonVersionOf(py)
  const found: Found = { ...base(path), path, source: 'custom', pythonVersion }
  return pythonVersion && isPython27(pythonVersion)
    ? withModules(py, found)
    : { ...found, state: 'invalid' }
}

/** 其余候选的并发探测上限；避免同时拉起过多 python.exe。 */
const PROBE_CONCURRENCY = 2
/** 路径中明确带有 Python 2 / 2.7 标识的高优先级候选。 */
const LIKELY_PY27 = /(?:^|[\\/])(?:python2(?:\.?7)?|py2\.?7)(?:[\\/.]|$)/i

interface ProbedCandidate {
  readonly py: Interpreter
  readonly pythonVersion: string | null
}

/** 受限并发探测其余候选，找到第一个 2.7 立即停止拉起新进程。 */
async function probeRest(
  indices: readonly number[],
  probeAt: (index: number) => Promise<ProbedCandidate>
): Promise<number | null> {
  if (!indices.length) return null
  let found27: number | null = null
  let cursor = 0
  const workerCount = Math.min(PROBE_CONCURRENCY, indices.length)
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (found27 === null && cursor < indices.length) {
        const index = indices[cursor++]!
        const probed = await probeAt(index)
        if (probed.pythonVersion && isPython27(probed.pythonVersion)) {
          if (found27 === null || index < found27) found27 = index
          return
        }
      }
    })
  )
  return found27
}

/**
 * 优先逐个探测像 2.7 的高优先级候选，其余候选以受限并发探测；
 * 命中第一个 2.7 立即提前结束，都不为 2.7 时按原始候选顺序报告第一个可运行的解释器。
 */
async function auto(deps: PythonEnvDeps, dir: WorkDir): Promise<PythonEnvStatus> {
  const list = await candidates(deps, dir.cwd)
  if (!list.length) return base(null)

  const results: (ProbedCandidate | undefined)[] = Array.from({ length: list.length })
  const highPriority: number[] = []
  const rest: number[] = []
  list.forEach((path, i) => (LIKELY_PY27.test(path) ? highPriority : rest).push(i))

  const probeAt = async (index: number): Promise<ProbedCandidate> => {
    const py: Interpreter = { run: deps.run, path: list[index]!, dir }
    const probed = { py, pythonVersion: await pythonVersionOf(py) }
    results[index] = probed
    return probed
  }

  let found27Index: number | null = null
  for (const index of highPriority) {
    const probed = await probeAt(index)
    if (probed.pythonVersion && isPython27(probed.pythonVersion)) {
      found27Index = index
      break
    }
  }
  if (found27Index === null) found27Index = await probeRest(rest, probeAt)

  const py27 = found27Index !== null ? results[found27Index] : undefined
  const chosen = py27 ?? results.find((p): p is ProbedCandidate => Boolean(p?.pythonVersion))
  if (!chosen) return base(null)
  const found: Found = {
    ...base(null),
    path: chosen.py.path,
    source: 'auto',
    pythonVersion: chosen.pythonVersion
  }
  return py27 ? withModules(chosen.py, found) : { ...found, state: 'invalid' }
}

async function detectNow(deps: PythonEnvDeps): Promise<PythonEnvStatus> {
  const customPath = await deps.customPath.get()
  return inWorkDir((dir) => (customPath ? custom(deps, dir, customPath) : auto(deps, dir)))
}

export function createPythonEnvService(deps: PythonEnvDeps): PythonEnvService {
  let cached: Promise<PythonEnvStatus> | null = null

  const detect = (): Promise<PythonEnvStatus> => {
    const next: Promise<PythonEnvStatus> = detectNow(deps).catch((error: unknown) => {
      if (cached === next) cached = null
      throw error
    })
    cached = next
    return next
  }

  const status = async (): Promise<PythonEnvStatus> => {
    const pending = cached ?? detect()
    const current = await pending
    // 指定的文件本来就无效时重新检测也是同样的结果，不必每次都运行
    const settled = current.source === 'custom' && current.state === 'invalid'
    if (current.path && !settled && !(await deps.isFile(current.path))) {
      return cached === pending ? detect() : (cached ?? detect())
    }
    return current
  }
  const pip = createPipInstaller(deps, { status, detect })

  return {
    status,
    detect,
    install: (module) => pip.run(module),
    ensurePip: () => pip.run('pip'),
    cancelInstall: () => pip.cancel(),
    sweep: () => sweepTemp(tmpdir(), WORK_DIR_PREFIX),
    async runIsolated(args, options) {
      const python = python27Of(await status())
      if (!python) return { code: null, stdout: '', stderr: '', error: 'not_found' }
      return runIsolated({ stream: deps.stream, python }, args, options)
    },
    async choosePath() {
      const chosen = await deps.choose()
      if (!isOk(chosen)) return chosen
      const version = await inWorkDir((dir) =>
        pythonVersionOf({ run: deps.run, path: chosen.value, dir })
      )
      if (!version) {
        return fail('invalid', '所选文件不是可以运行的 Python', { code: 'python_invalid' })
      }
      if (!isPython27(version)) {
        return fail('invalid', `所选的 Python 是 ${version}，需要 2.7`, {
          code: 'python_not_27',
          params: { version }
        })
      }
      await deps.customPath.set(chosen.value)
      return ok(await detect())
    },
    async resetPath() {
      await deps.customPath.set(null)
      return detect()
    }
  }
}
