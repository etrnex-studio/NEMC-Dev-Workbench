/** 基础设施工作线程宿主：按需拉起 process-worker.js，空闲自动回收，支持流式输出与中止信号。 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import {
  execProcessDirect,
  spawnStreamingDirect,
  type ProcessResult,
  type ProcessRunInput,
  type ProcessWorkerMessage,
  type ProcessWorkerRequest,
  type StreamHooks
} from '../workers/process-worker'

export interface ProcessWorkerLike {
  postMessage(value: unknown): void
  terminate(): Promise<number>
  ref?(): void
  unref?(): void
  on(event: 'message', listener: (value: unknown) => void): this
  on(event: 'error', listener: (err: Error) => void): this
  on(event: 'exit', listener: (code: number) => void): this
}

export interface ProcessWorkerHostOptions {
  readonly workerPath?: string
  readonly idleTimeoutMs?: number
  readonly createWorker?: (workerPath: string) => ProcessWorkerLike
}

export interface ProcessWorkerHost {
  runProcess(input: ProcessRunInput): Promise<ProcessResult>
  runStreaming(input: ProcessRunInput, hooks?: StreamHooks): Promise<ProcessResult>
  treeSize(path: string): Promise<number>
  treeSizeSum(paths: readonly string[]): Promise<number>
  dispose(): void
}

interface PendingCall {
  readonly worker: ProcessWorkerLike
  readonly resolve: (value: unknown) => void
  readonly reject: (error: Error) => void
  readonly onStdout?: (line: string) => void
  readonly onOutput?: (line: string) => void
  readonly cleanup?: () => void
}

interface HostState {
  readonly workerPath: string
  readonly idleTimeoutMs: number
  readonly createWorker: (workerPath: string) => ProcessWorkerLike
  readonly pending: Map<number, PendingCall>
  worker: ProcessWorkerLike | null
  idleTimer: ReturnType<typeof setTimeout> | null
  disposed: boolean
  nextId: number
}

const DEFAULT_IDLE_TIMEOUT_MS = 30_000
const MAX_PENDING = 512

const FAILED_RESULT: ProcessResult = { code: null, stdout: '', stderr: '', error: 'failed' }

function safeTerminate(worker: ProcessWorkerLike): void {
  void worker.terminate().catch(() => undefined)
}

function clearIdleTimer(state: HostState): void {
  if (!state.idleTimer) return
  clearTimeout(state.idleTimer)
  state.idleTimer = null
}

function updateIdleLifecycle(state: HostState): void {
  if (state.pending.size > 0 || !state.worker || state.disposed) return
  state.worker.unref?.()
  clearIdleTimer(state)
  const target = state.worker
  state.idleTimer = setTimeout(() => {
    state.idleTimer = null
    if (state.disposed || state.pending.size > 0 || state.worker !== target) return
    state.worker = null
    safeTerminate(target)
  }, state.idleTimeoutMs)
  state.idleTimer.unref?.()
}

function rejectMatching(
  state: HostState,
  pred: (call: PendingCall) => boolean,
  reason: string
): void {
  for (const [id, call] of [...state.pending.entries()]) {
    if (!pred(call)) continue
    state.pending.delete(id)
    call.cleanup?.()
    call.reject(new Error(reason))
  }
  updateIdleLifecycle(state)
}

function handleMessage(state: HostState, worker: ProcessWorkerLike, raw: unknown): void {
  const msg = raw as ProcessWorkerMessage
  if (typeof msg?.id !== 'number') return
  const call = state.pending.get(msg.id)
  if (!call || call.worker !== worker) return
  if (msg.type === 'stdout') return void call.onStdout?.(msg.line)
  if (msg.type === 'stderr') return void call.onOutput?.(msg.line)
  state.pending.delete(msg.id)
  call.cleanup?.()
  updateIdleLifecycle(state)
  if (msg.type === 'result') call.resolve(msg.result)
  else call.reject(new Error(msg.error || '子进程工作线程执行失败'))
}

function ensureWorker(state: HostState): ProcessWorkerLike {
  if (state.worker) return state.worker
  const worker = state.createWorker(state.workerPath)
  worker.on('message', (data) => handleMessage(state, worker, data))
  worker.on('error', (error) => {
    if (state.worker === worker) {
      state.worker = null
      clearIdleTimer(state)
    }
    rejectMatching(state, (call) => call.worker === worker, error.message)
  })
  worker.on('exit', (code) => {
    if (state.worker === worker) {
      state.worker = null
      clearIdleTimer(state)
    }
    rejectMatching(state, (call) => call.worker === worker, `工作线程已退出（code=${code}）`)
  })
  state.worker = worker
  return worker
}

interface RequestConfig {
  readonly build: (id: number) => ProcessWorkerRequest
  readonly onStdout?: (line: string) => void
  readonly onOutput?: (line: string) => void
  readonly signal?: AbortSignal
}

function sendAbort(state: HostState, worker: ProcessWorkerLike, targetId: number): void {
  if (state.disposed || state.worker !== worker) return
  try {
    worker.postMessage({
      id: state.nextId++,
      kind: 'abort',
      targetId
    } satisfies ProcessWorkerRequest)
  } catch {
    // 工作线程已退出时无需发送中止消息
  }
}

function sendRequest<T>(state: HostState, config: RequestConfig): Promise<T> {
  if (state.disposed) return Promise.reject(new Error('子进程工作线程已关闭'))
  if (state.pending.size >= MAX_PENDING) return Promise.reject(new Error('子进程工作线程队列已满'))
  return new Promise<T>((resolve, reject) => {
    clearIdleTimer(state)
    const worker = ensureWorker(state)
    worker.ref?.()
    const id = state.nextId++
    const abort = () => sendAbort(state, worker, id)
    config.signal?.addEventListener('abort', abort, { once: true })
    const cleanup = () => config.signal?.removeEventListener('abort', abort)
    state.pending.set(id, {
      worker,
      resolve: resolve as (v: unknown) => void,
      reject,
      onStdout: config.onStdout,
      onOutput: config.onOutput,
      cleanup
    })
    try {
      worker.postMessage(config.build(id))
    } catch (error) {
      state.pending.delete(id)
      cleanup()
      updateIdleLifecycle(state)
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
}

const cloneInput = (input: ProcessRunInput): ProcessRunInput => ({
  file: input.file,
  args: [...input.args],
  cwd: input.cwd,
  timeoutMs: input.timeoutMs,
  env: input.env ? { ...input.env } : undefined
})

export function createProcessWorkerHost(options: ProcessWorkerHostOptions = {}): ProcessWorkerHost {
  const state: HostState = {
    workerPath: options.workerPath ?? join(__dirname, 'process-worker.js'),
    idleTimeoutMs: options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS,
    createWorker: options.createWorker ?? ((path) => new Worker(path)),
    pending: new Map(),
    worker: null,
    idleTimer: null,
    disposed: false,
    nextId: 1
  }

  return {
    runProcess: (input) =>
      sendRequest<ProcessResult>(state, {
        build: (id) => ({ id, kind: 'run', input: cloneInput(input) })
      }).catch(() => FAILED_RESULT),

    runStreaming(input, hooks = {}) {
      if (hooks.signal?.aborted) return Promise.resolve(FAILED_RESULT)
      return sendRequest<ProcessResult>(state, {
        build: (id) => ({
          id,
          kind: 'stream',
          input: {
            ...cloneInput(input),
            wantStdout: Boolean(hooks.onStdout),
            wantStderr: Boolean(hooks.onOutput)
          }
        }),
        onStdout: hooks.onStdout,
        onOutput: hooks.onOutput,
        signal: hooks.signal
      }).catch(() => FAILED_RESULT)
    },

    treeSize: (path) =>
      sendRequest<number>(state, { build: (id) => ({ id, kind: 'tree-size', path }) }),

    treeSizeSum: (paths) =>
      paths.length === 0
        ? Promise.resolve(0)
        : sendRequest<number>(state, {
            build: (id) => ({ id, kind: 'tree-size-sum', paths: [...paths] })
          }),

    dispose() {
      clearIdleTimer(state)
      state.disposed = true
      rejectMatching(state, () => true, '子进程工作线程已关闭')
      if (state.worker) safeTerminate(state.worker)
      state.worker = null
    }
  }
}

const DEFAULT_WORKER_PATH = join(__dirname, 'process-worker.js')
let defaultHost: ProcessWorkerHost | null = null
let workerUnavailable = false

/** 返回共享的工作线程宿主；在测试环境或缺少编译产物时返回 null，由调用方直接回退。 */
export function getProcessWorkerHost(): ProcessWorkerHost | null {
  if (workerUnavailable || process.env['VITEST']) return null
  if (defaultHost) return defaultHost
  if (!existsSync(DEFAULT_WORKER_PATH)) {
    workerUnavailable = true
    return null
  }
  defaultHost = createProcessWorkerHost({ workerPath: DEFAULT_WORKER_PATH })
  return defaultHost
}

/** 退出应用时释放共享工作线程，终止在途子进程与目录统计。 */
export function disposeProcessWorkerHost(): void {
  if (!defaultHost) return
  defaultHost.dispose()
  defaultHost = null
}

/** 供回退路径复用的直接执行入口。 */
export { execProcessDirect, spawnStreamingDirect }
