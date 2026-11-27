import { execFile, spawn } from 'node:child_process'

export interface ProcessResult {
  /** 退出码；被超时终止或无法启动时为 null。 */
  readonly code: number | null
  readonly stdout: string
  readonly stderr: string
  /** 无法启动（找不到文件、没有权限）或超时时的原因。 */
  readonly error: 'not_found' | 'timeout' | 'failed' | null
}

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

const MAX_OUTPUT = 4 * 1024 * 1024

/** 启动失败的原因：文件不存在或没有执行权限为 not_found，其他（如 Windows 拒绝直接运行 .bat 的 EINVAL）为 failed。 */
const startError = (error: unknown): ProcessResult['error'] => {
  const code = (error as NodeJS.ErrnoException | null)?.code
  return code === 'ENOENT' || code === 'EACCES' ? 'not_found' : 'failed'
}

const notStarted = (error: unknown): ProcessResult => ({
  code: null,
  stdout: '',
  stderr: '',
  error: startError(error)
})

/**
 * 运行外部可执行文件：不经 shell，参数以数组传递，有超时与输出上限，不弹出控制台窗口。
 * 失败时也返回结果（不抛异常），由调用方判断 code 与 error。
 */
export const runProcess: ProcessRunner = (file, args, options = {}) =>
  new Promise((resolve) => {
    try {
      startExecFile({ file, args, options }, resolve)
    } catch (error) {
      // 参数或文件不被接受时 execFile 会同步抛出
      resolve(notStarted(error))
    }
  })

/** 要运行的程序、参数与选项。 */
interface Command<O> {
  readonly file: string
  readonly args: readonly string[]
  readonly options: O
}

function startExecFile(
  { file, args, options }: Command<RunOptions>,
  resolve: (result: ProcessResult) => void
): void {
  execFile(
    file,
    [...args],
    {
      cwd: options.cwd,
      timeout: options.timeoutMs ?? 15_000,
      maxBuffer: MAX_OUTPUT,
      windowsHide: true,
      shell: false,
      env: { ...process.env, ...options.env }
    },
    (error, stdout, stderr) => {
      const out = { stdout: String(stdout), stderr: String(stderr) }
      if (!error) return resolve({ code: 0, ...out, error: null })
      const failure = error as NodeJS.ErrnoException & { killed?: boolean; code?: unknown }
      if (failure.code === 'ENOENT' || failure.code === 'EACCES') {
        return resolve({ code: null, ...out, error: 'not_found' })
      }
      if (failure.killed) return resolve({ code: null, ...out, error: 'timeout' })
      const code = typeof failure.code === 'number' ? failure.code : null
      resolve({ code, ...out, error: code === null ? 'failed' : null })
    }
  )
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

/** 把分段到达的文本切成整行。 */
function lineSplitter(emit: (line: string) => void) {
  let pending = ''
  return {
    push(text: string): void {
      const lines = (pending + text).split(/\r\n|\r|\n/)
      pending = lines.pop() ?? ''
      for (const line of lines) if (line.trim()) emit(line)
    },
    flush(): void {
      if (pending.trim()) emit(pending)
      pending = ''
    }
  }
}

export type StreamingRunner = (
  file: string,
  args: readonly string[],
  options?: StreamOptions
) => Promise<ProcessResult>

/** 与 runProcess 相同，但边运行边回报输出（例如 git clone --progress、pip install），并且可以中止。 */
export const runStreaming: StreamingRunner = (file, args, options = {}) =>
  new Promise((resolve) => {
    try {
      startSpawn({ file, args, options }, resolve)
    } catch (error) {
      // 参数或文件不被接受时 spawn 会同步抛出
      resolve(notStarted(error))
    }
  })

function startSpawn(
  { file, args, options }: Command<StreamOptions>,
  resolve: (result: ProcessResult) => void
): void {
  const child = spawn(file, [...args], {
    cwd: options.cwd,
    windowsHide: true,
    shell: false,
    env: { ...process.env, ...options.env }
  })
  const out = { stdout: '', stderr: '' }
  const stdoutLines = lineSplitter((line) => options.onStdout?.(line))
  const stderrLines = lineSplitter((line) => options.onOutput?.(line))
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    child.kill()
  }, options.timeoutMs ?? 15_000)
  const abort = () => child.kill()
  options.signal?.addEventListener('abort', abort, { once: true })
  if (options.signal?.aborted) abort()
  child.stdout.on('data', (chunk: Buffer) => {
    const text = chunk.toString()
    if (out.stdout.length < MAX_OUTPUT) out.stdout += text
    stdoutLines.push(text)
  })
  child.stderr.on('data', (chunk: Buffer) => {
    const text = chunk.toString()
    if (out.stderr.length < MAX_OUTPUT) out.stderr += text
    stderrLines.push(text)
  })
  const finish = (result: ProcessResult) => {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', abort)
    stdoutLines.flush()
    stderrLines.flush()
    resolve(result)
  }
  child.once('error', (error) => finish({ code: null, ...out, error: startError(error) }))
  child.once('close', (code) => {
    if (timedOut) return finish({ code: null, ...out, error: 'timeout' })
    finish({ code, ...out, error: code === null ? 'failed' : null })
  })
}
