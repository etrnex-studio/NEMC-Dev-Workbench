/** 子进程与目录体积统计工作线程：将 Windows CreateProcessW 与目录遍历移出主线程与 libuv 线程池。 */
import { execFile, spawn } from 'node:child_process'
import { lstatSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parentPort, type MessagePort } from 'node:worker_threads'

export interface ProcessResult {
  /** 退出码；被超时终止或无法启动时为 null。 */
  readonly code: number | null
  readonly stdout: string
  readonly stderr: string
  /** 无法启动（找不到文件、没有权限）或超时时的原因。 */
  readonly error: 'not_found' | 'timeout' | 'failed' | null
}

export interface ProcessRunInput {
  readonly file: string
  readonly args: readonly string[]
  readonly cwd?: string
  readonly timeoutMs?: number
  /** 追加到当前进程环境变量上的变量。 */
  readonly env?: Readonly<Record<string, string>>
}

export interface ProcessStreamInput extends ProcessRunInput {
  readonly wantStdout?: boolean
  readonly wantStderr?: boolean
}

export type ProcessWorkerRequest =
  | { readonly id: number; readonly kind: 'run'; readonly input: ProcessRunInput }
  | { readonly id: number; readonly kind: 'stream'; readonly input: ProcessStreamInput }
  | { readonly id: number; readonly kind: 'abort'; readonly targetId: number }
  | { readonly id: number; readonly kind: 'tree-size'; readonly path: string }
  | { readonly id: number; readonly kind: 'tree-size-sum'; readonly paths: readonly string[] }

export type ProcessWorkerMessage =
  | { readonly id: number; readonly type: 'stdout'; readonly line: string }
  | { readonly id: number; readonly type: 'stderr'; readonly line: string }
  | { readonly id: number; readonly type: 'result'; readonly result: ProcessResult | number }
  | { readonly id: number; readonly type: 'error'; readonly error: string }

export interface StreamHooks {
  readonly onOutput?: (line: string) => void
  readonly onStdout?: (line: string) => void
  readonly signal?: AbortSignal
}

const MAX_OUTPUT = 4 * 1024 * 1024
const DEFAULT_TIMEOUT_MS = 15_000
const STAT_YIELD_BATCH = 64

/** 启动失败的原因：文件不存在或没有执行权限为 not_found，其他为 failed。 */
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

const abortedResult = (): ProcessResult => ({
  code: null,
  stdout: '',
  stderr: '',
  error: 'failed'
})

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

function mapExecOutcome(
  error: Error | null,
  stdout: string | Buffer,
  stderr: string | Buffer
): ProcessResult {
  const out = { stdout: String(stdout), stderr: String(stderr) }
  if (!error) return { code: 0, ...out, error: null }
  const failure = error as NodeJS.ErrnoException & { killed?: boolean; code?: unknown }
  if (failure.code === 'ENOENT' || failure.code === 'EACCES') {
    return { code: null, ...out, error: 'not_found' }
  }
  if (failure.killed) return { code: null, ...out, error: 'timeout' }
  const code = typeof failure.code === 'number' ? failure.code : null
  return { code, ...out, error: code === null ? 'failed' : null }
}

/** 直接运行外部可执行文件（不经 shell），供工作线程执行与测试环境回退共用。 */
export function execProcessDirect(input: ProcessRunInput): Promise<ProcessResult> {
  return new Promise((resolve) => {
    try {
      execFile(
        input.file,
        [...input.args],
        {
          cwd: input.cwd,
          timeout: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
          maxBuffer: MAX_OUTPUT,
          windowsHide: true,
          shell: false,
          env: { ...process.env, ...input.env }
        },
        (error, stdout, stderr) => resolve(mapExecOutcome(error, stdout, stderr))
      )
    } catch (error) {
      // 参数或文件不被接受时 execFile 会同步抛出
      resolve(notStarted(error))
    }
  })
}

function bindStreamChild(
  input: ProcessRunInput,
  hooks: StreamHooks,
  resolve: (result: ProcessResult) => void
): void {
  const child = spawn(input.file, [...input.args], {
    cwd: input.cwd,
    windowsHide: true,
    shell: false,
    env: { ...process.env, ...input.env }
  })
  const out = { stdout: '', stderr: '' }
  const stdoutLines = lineSplitter((line) => hooks.onStdout?.(line))
  const stderrLines = lineSplitter((line) => hooks.onOutput?.(line))
  let timedOut = false
  let aborted = false
  let settled = false
  const timer = setTimeout(() => {
    timedOut = true
    child.kill()
  }, input.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  const abort = () => {
    aborted = true
    child.kill()
  }
  hooks.signal?.addEventListener('abort', abort, { once: true })
  const finish = (result: ProcessResult) => {
    if (settled) return
    settled = true
    clearTimeout(timer)
    hooks.signal?.removeEventListener('abort', abort)
    stdoutLines.flush()
    stderrLines.flush()
    resolve(result)
  }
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
  child.once('error', (error) => finish({ code: null, ...out, error: startError(error) }))
  child.once('close', (code) => {
    if (timedOut) return finish({ code: null, ...out, error: 'timeout' })
    if (aborted) return finish({ code: null, ...out, error: 'failed' })
    finish({ code, ...out, error: code === null ? 'failed' : null })
  })
}

/** 流式运行外部可执行文件并逐行回调输出，支持超时与中止信号。 */
export function spawnStreamingDirect(
  input: ProcessRunInput,
  hooks: StreamHooks = {}
): Promise<ProcessResult> {
  if (hooks.signal?.aborted) return Promise.resolve(abortedResult())
  return new Promise((resolve) => {
    try {
      bindStreamChild(input, hooks, resolve)
    } catch (error) {
      // 参数或文件不被接受时 spawn 会同步抛出
      resolve(notStarted(error))
    }
  })
}

const yieldWorkerLoop = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

function readDirNamesSync(dir: string): string[] {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}

function lstatSafeSync(target: string) {
  try {
    return lstatSync(target)
  } catch {
    return null
  }
}

/** 在工作线程自身 OS 线程上统计目录体积：不跟随符号链接/联接，分片让出事件循环，不占用 libuv 线程池。 */
export async function computeTreeSizeInWorker(root: string): Promise<number> {
  const stack: string[] = [root]
  let total = 0
  let visited = 0
  while (stack.length > 0) {
    const current = stack.pop()
    if (!current) continue
    visited += 1
    if (visited % STAT_YIELD_BATCH === 0) await yieldWorkerLoop()
    const info = lstatSafeSync(current)
    if (!info || info.isSymbolicLink()) continue
    if (!info.isDirectory()) {
      total += info.size
      continue
    }
    for (const name of readDirNamesSync(current)) stack.push(join(current, name))
  }
  return total
}

/** 顺序累加多个路径的目录体积，供存储总览单次 RPC 完成统计。 */
export async function computeTreeSizeSumInWorker(paths: readonly string[]): Promise<number> {
  let total = 0
  for (const path of paths) total += await computeTreeSizeInWorker(path)
  return total
}

/** 将请求分派到对应的执行函数；供工作线程入口与消息通道测试共用。 */
export function attachProcessWorkerPort(port: Pick<MessagePort, 'on' | 'postMessage'>): void {
  const activeStreams = new Map<number, AbortController>()

  async function dispatch(req: ProcessWorkerRequest): Promise<ProcessResult | number> {
    if (req.kind === 'run') return execProcessDirect(req.input)
    if (req.kind === 'tree-size') return computeTreeSizeInWorker(req.path)
    if (req.kind === 'tree-size-sum') return computeTreeSizeSumInWorker(req.paths)
    if (req.kind === 'abort') {
      activeStreams.get(req.targetId)?.abort()
      return 0
    }
    const controller = new AbortController()
    activeStreams.set(req.id, controller)
    try {
      return await spawnStreamingDirect(req.input, {
        signal: controller.signal,
        onStdout: req.input.wantStdout
          ? (line) =>
              port.postMessage({ id: req.id, type: 'stdout', line } satisfies ProcessWorkerMessage)
          : undefined,
        onOutput: req.input.wantStderr
          ? (line) =>
              port.postMessage({ id: req.id, type: 'stderr', line } satisfies ProcessWorkerMessage)
          : undefined
      })
    } finally {
      activeStreams.delete(req.id)
    }
  }

  port.on('message', (req: ProcessWorkerRequest) => {
    if (req.kind === 'abort') {
      activeStreams.get(req.targetId)?.abort()
      return
    }
    void dispatch(req).then(
      (result) =>
        port.postMessage({ id: req.id, type: 'result', result } satisfies ProcessWorkerMessage),
      (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        port.postMessage({
          id: req.id,
          type: 'error',
          error: message
        } satisfies ProcessWorkerMessage)
      }
    )
  })
}

if (parentPort) {
  attachProcessWorkerPort(parentPort)
}
