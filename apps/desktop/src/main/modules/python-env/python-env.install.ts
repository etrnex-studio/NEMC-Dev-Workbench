/** 经用户的 Python 2.7 自带的 pip 安装模块，没有 pip 时经 ensurepip 补上；同一时间只运行一个。 */
import { fail, isOk, ok, type Failure, type Result } from '@workbench/shared'
import type { PythonEnvStatus, PythonModuleId } from '../../../shared/dto/python-env'
import type { ProcessResult, StreamingRunner } from '../../infra/process-runner'
import { MODULES } from './python-env.modules'
import { inWorkDir, isolatedEnv, isPython27, ISOLATED, noModule } from './python-env.probe'

export interface PipDeps {
  readonly stream: StreamingRunner
  /** 安装过程的一行输出，交给界面显示。 */
  readonly output: (line: string) => void
}

/** 安装前取检测结果，结束后重新检测。 */
interface Detection {
  status(): Promise<PythonEnvStatus>
  detect(): Promise<PythonEnvStatus>
}

/** 一个模块，或 pip 本身（ensurepip）。 */
type InstallTask = PythonModuleId | 'pip'

export interface PipInstaller {
  run(task: InstallTask): Promise<Result<PythonEnvStatus>>
  /** 结束正在运行的 pip 或 ensurepip；没有时什么也不做。 */
  cancel(): void
}

/** 下载与安装依赖网络，较慢的源要几分钟。 */
const PIP_TIMEOUT = 10 * 60_000
const MAX_LINE = 500
/** -u：不缓冲输出，界面才能逐行看到进度。 */
const UNBUFFERED = '-u'

interface Task {
  /** `-m` 之后的参数。 */
  readonly args: readonly string[]
  /** 运行的模块本身不存在时的输出。 */
  readonly noModule: RegExp
  readonly missing: () => Failure
  readonly exited: (exitCode: number) => Failure
}

const pipTask = (id: PythonModuleId): Task => ({
  args: ['pip', ...MODULES[id].pipArgs],
  noModule: noModule('pip'),
  missing: () => fail('invalid', '这个 Python 没有 pip', { code: 'pip_missing' }),
  exited: (exitCode) =>
    fail('unknown', `pip 运行失败（退出码 ${exitCode}）`, {
      code: 'pip_failed',
      params: { exitCode }
    })
})

const TASKS: Readonly<Record<InstallTask, Task>> = {
  pylint: pipTask('pylint'),
  sdk: pipTask('sdk'),
  pip: {
    args: ['ensurepip'],
    noModule: noModule('ensurepip'),
    missing: () => fail('invalid', '这个 Python 没有附带 ensurepip', { code: 'ensurepip_missing' }),
    exited: (exitCode) =>
      fail('unknown', `ensurepip 运行失败（退出码 ${exitCode}）`, {
        code: 'ensurepip_failed',
        params: { exitCode }
      })
  }
}

/** 检测确认过的 Python 2.7；其他状态不运行。 */
function pythonOf(status: PythonEnvStatus): string | null {
  if (status.state !== 'ready' && status.state !== 'incomplete') return null
  return status.path && status.pythonVersion && isPython27(status.pythonVersion)
    ? status.path
    : null
}

const notReady = (): Failure =>
  fail('invalid', '没有可用的 Python 2.7，请重新检测', { code: 'python_not_ready' })
const cancelled = (): Failure => fail('invalid', '已取消', { code: 'cancelled' })

function outcomeOf(task: Task, result: ProcessResult): Result<null> {
  if (result.code === 0) return ok(null)
  if (result.error === 'timeout')
    return fail('unknown', '安装超时，已停止', { code: 'pip_timeout' })
  if (result.error === 'not_found') return notReady()
  if (task.noModule.test(`${result.stderr}\n${result.stdout}`)) return task.missing()
  return task.exited(result.code ?? -1)
}

/** 显示在输出开头的命令行；路径带空格时加引号。 */
const commandLine = (python: string, args: readonly string[]): string =>
  `> ${python.includes(' ') ? `"${python}"` : python} ${args.join(' ')}`

export function createPipInstaller(deps: PipDeps, detection: Detection): PipInstaller {
  let running: AbortController | null = null
  const emit = (line: string): void => deps.output(line.slice(0, MAX_LINE))

  /** 与检测相同的隔离：新建的空临时目录、-E，PYLINTRC 与 PYLINTHOME 指向临时目录。 */
  function execute(python: string, args: readonly string[], signal: AbortSignal) {
    emit(commandLine(python, args))
    return inWorkDir((dir) =>
      deps.stream(python, args, {
        cwd: dir.cwd,
        timeoutMs: PIP_TIMEOUT,
        env: isolatedEnv(dir),
        signal,
        onOutput: emit,
        onStdout: emit
      })
    )
  }

  async function run(task: Task, signal: AbortSignal): Promise<Result<PythonEnvStatus>> {
    const python = pythonOf(await detection.status())
    if (!python) return notReady()
    if (signal.aborted) return cancelled()
    const result = await execute(python, [ISOLATED, UNBUFFERED, '-m', ...task.args], signal)
    const done = signal.aborted ? cancelled() : outcomeOf(task, result)
    const next = await detection.detect()
    return isOk(done) ? ok(next) : done
  }

  return {
    async run(task) {
      if (running) return fail('invalid', '已有安装正在进行', { code: 'pip_busy' })
      const controller = new AbortController()
      running = controller
      try {
        return await run(TASKS[task], controller.signal)
      } finally {
        running = null
      }
    },
    cancel: () => running?.abort()
  }
}
