/** Python 环境的检测、设置与模块安装（python-env.install.ts）；结果缓存，重新检测或改设置时刷新。 */
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { PythonEnvStatus, PythonModuleId } from '../../../shared/dto/python-env'
import type { ProcessResult } from '../../infra/process-runner'
import { tmpdir } from 'node:os'
import { isFile } from '../../infra/fs-probe'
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

/** 候选同时确认版本，按顺序取第一个 2.7；都不是时报告第一个能运行的解释器，让用户知道找到的是什么。 */
async function auto(deps: PythonEnvDeps, dir: WorkDir): Promise<PythonEnvStatus> {
  const probed = await Promise.all(
    (await candidates(deps, dir.cwd)).map(async (path) => {
      const py: Interpreter = { run: deps.run, path, dir }
      return { py, pythonVersion: await pythonVersionOf(py) }
    })
  )
  const py27 = probed.find((p) => p.pythonVersion && isPython27(p.pythonVersion))
  const chosen = py27 ?? probed.find((p) => p.pythonVersion)
  if (!chosen) return base(null)
  const { py, pythonVersion } = chosen
  const found: Found = { ...base(null), path: py.path, source: 'auto', pythonVersion }
  return py27 ? withModules(py, found) : { ...found, state: 'invalid' }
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
    const current = await (cached ?? detect())
    // 指定的文件本来就无效时重新检测也是同样的结果，不必每次都运行
    const settled = current.source === 'custom' && current.state === 'invalid'
    return current.path && !settled && !(await isFile(current.path)) ? detect() : current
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
