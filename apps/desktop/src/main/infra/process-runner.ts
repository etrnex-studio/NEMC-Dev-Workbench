/** 子进程执行入口：在已构建环境中经工作线程启动外部进程（避免阻塞主线程），测试与未构建环境自动回退直接执行。 */
import {
  execProcessDirect,
  getProcessWorkerHost,
  spawnStreamingDirect
} from './process-worker-host'
import type { ProcessResult } from '../workers/process-worker'

export type { ProcessResult }

interface RunOptions {
  readonly cwd?: string
  readonly timeoutMs?: number
  /** 追加到当前进程环境变量上的变量。 */
  readonly env?: Readonly<Record<string, string>>
}

export type ProcessRunner = (
  file: string,
  args: readonly string[],
  options?: RunOptions
) => Promise<ProcessResult>

/**
 * 运行外部可执行文件：不经 shell，参数以数组传递，有超时与输出上限，不弹出控制台窗口。
 * 失败时也返回结果（不抛异常），由调用方判断 code 与 error。
 */
export const runProcess: ProcessRunner = (file, args, options = {}) => {
  const input = { file, args, ...options }
  const host = getProcessWorkerHost()
  return host ? host.runProcess(input) : execProcessDirect(input)
}

export type DetachedLauncher = (
  file: string,
  args: readonly string[],
  /** verbatim 为 true 时参数原样以空格连接（Windows），由调用方负责引号。 */
  options: { cwd: string; verbatim?: boolean }
) => Promise<{ pid: number | null; exited: Promise<number | null> }>

interface StreamOptions extends RunOptions {
  /** 每行 stderr 输出（按回车或换行切分，跨段到达的一行合并后回报），用于显示进度。 */
  readonly onOutput?: (line: string) => void
  /** 每行 stdout 输出；没有换行结尾的部分等到下一段或进程结束时回报。 */
  readonly onStdout?: (line: string) => void
  /** 中止时结束进程，结果的 error 为 failed、code 为 null。 */
  readonly signal?: AbortSignal
}

export type StreamingRunner = (
  file: string,
  args: readonly string[],
  options?: StreamOptions
) => Promise<ProcessResult>

/** 与 runProcess 相同，但边运行边回报输出（例如 git clone --progress、pip install），并且可以中止。 */
export const runStreaming: StreamingRunner = (file, args, options = {}) => {
  const input = {
    file,
    args,
    cwd: options.cwd,
    timeoutMs: options.timeoutMs,
    env: options.env
  }
  const hooks = {
    onOutput: options.onOutput,
    onStdout: options.onStdout,
    signal: options.signal
  }
  const host = getProcessWorkerHost()
  return host ? host.runStreaming(input, hooks) : spawnStreamingDirect(input, hooks)
}
