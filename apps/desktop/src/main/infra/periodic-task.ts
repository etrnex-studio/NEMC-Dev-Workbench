/**
 * 周期后台任务调度器：串行 setTimeout（非 setInterval）+ unref + 失败退避 + 离线/休眠跳过 + 手动冷却。
 * 供应用更新检查与开发包渠道检查共用，避免重入堆积、无意义离线报错与退出挂起。
 */

export type PeriodicOutcome = 'ok' | 'skip' | 'error' | 'rate_limited'

export interface PeriodicTaskSpec {
  /** 启动后首次执行的延迟（毫秒）。 */
  readonly initialDelayMs: number
  /** 正常两次执行结束到下次触发的间隔（毫秒）。 */
  readonly intervalMs: number
  /** 连续失败或限流时的最大退避间隔（毫秒），默认 60 分钟。 */
  readonly maxBackoffMs?: number
  /** 单次执行体；抛出异常按 error 处理。 */
  readonly run: () => Promise<PeriodicOutcome>
}

export interface PeriodicTask {
  /** 启动调度；重复调用或已销毁后调用无效果。 */
  start(): void
  /** 记录外部已刚完成一次等效操作（如用户手动点检查）：清零退避并重置下一次间隔。 */
  noteActivity(): void
  /** 停止调度并清理挂起定时器；已进行中的执行结束后不再续排。 */
  dispose(): void
}

export type PeriodicTaskFactory = (spec: PeriodicTaskSpec) => PeriodicTask

export interface PeriodicTimer {
  unref?: () => void
}

export interface PeriodicRuntimeEnv {
  readonly setTimer?: (task: () => void, ms: number) => PeriodicTimer
  readonly clearTimer?: (timer: PeriodicTimer) => void
  readonly isOnline?: () => boolean
  readonly isSuspended?: () => boolean
}

export interface PowerMonitorLike {
  on(event: 'suspend' | 'resume', listener: () => void): unknown
  off(event: 'suspend' | 'resume', listener: () => void): unknown
}

const DEFAULT_MAX_BACKOFF_MS = 60 * 60 * 1000
const RATE_LIMIT_FAILURE_STEP = 3

/** 计算下一次触发延迟：ok/skip 维持基础间隔，error 指数退避，rate_limited 直接封顶。 */
export function nextPeriodicDelay(input: {
  readonly outcome: PeriodicOutcome
  readonly failures: number
  readonly intervalMs: number
  readonly maxBackoffMs: number
}): { readonly delayMs: number; readonly failures: number } {
  const { outcome, failures, intervalMs, maxBackoffMs } = input
  const cap = Math.max(intervalMs, maxBackoffMs)
  if (outcome === 'ok') return { delayMs: intervalMs, failures: 0 }
  if (outcome === 'skip') return { delayMs: intervalMs, failures }
  if (outcome === 'rate_limited') return { delayMs: cap, failures: RATE_LIMIT_FAILURE_STEP }
  const nextFailures = Math.min(failures + 1, RATE_LIMIT_FAILURE_STEP + 1)
  const delayMs = Math.min(cap, intervalMs * 2 ** Math.min(nextFailures - 1, 3))
  return { delayMs, failures: nextFailures }
}

function defaultSetTimer(task: () => void, ms: number): PeriodicTimer {
  const handle = setTimeout(task, ms)
  handle.unref?.()
  return handle
}

function defaultClearTimer(timer: PeriodicTimer): void {
  clearTimeout(timer as ReturnType<typeof setTimeout>)
}

interface PeriodicState {
  readonly spec: PeriodicTaskSpec
  readonly setTimer: (task: () => void, ms: number) => PeriodicTimer
  readonly clearTimer: (timer: PeriodicTimer) => void
  readonly isOnline: () => boolean
  readonly isSuspended: () => boolean
  readonly maxBackoffMs: number
  started: boolean
  disposed: boolean
  running: boolean
  failures: number
  timer: PeriodicTimer | null
}

function clearPending(state: PeriodicState): void {
  if (!state.timer) return
  state.clearTimer(state.timer)
  state.timer = null
}

function scheduleNext(state: PeriodicState, ms: number): void {
  if (state.disposed || !state.started) return
  clearPending(state)
  const handle = state.setTimer(() => {
    if (state.timer === handle) state.timer = null
    void executeTick(state)
  }, ms)
  handle.unref?.()
  state.timer = handle
}

async function executeTick(state: PeriodicState): Promise<void> {
  if (state.disposed || !state.started || state.running) return
  if (state.isSuspended() || !state.isOnline()) {
    scheduleNext(state, state.spec.intervalMs)
    return
  }
  state.running = true
  let outcome: PeriodicOutcome
  try {
    outcome = await state.spec.run()
  } catch {
    outcome = 'error'
  } finally {
    state.running = false
  }
  if (state.disposed || !state.started) return
  const next = nextPeriodicDelay({
    outcome,
    failures: state.failures,
    intervalMs: state.spec.intervalMs,
    maxBackoffMs: state.maxBackoffMs
  })
  state.failures = next.failures
  scheduleNext(state, next.delayMs)
}

/** 创建带退避、离线/休眠保护与单飞互斥的串行周期任务。 */
export function createPeriodicTask(
  spec: PeriodicTaskSpec,
  env: PeriodicRuntimeEnv = {}
): PeriodicTask {
  const state: PeriodicState = {
    spec,
    setTimer: env.setTimer ?? defaultSetTimer,
    clearTimer: env.clearTimer ?? defaultClearTimer,
    isOnline: env.isOnline ?? (() => true),
    isSuspended: env.isSuspended ?? (() => false),
    maxBackoffMs: spec.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS,
    started: false,
    disposed: false,
    running: false,
    failures: 0,
    timer: null
  }
  return {
    start() {
      if (state.disposed || state.started) return
      state.started = true
      scheduleNext(state, spec.initialDelayMs)
    },
    noteActivity() {
      state.failures = 0
      if (state.disposed || !state.started || state.running) return
      scheduleNext(state, spec.intervalMs)
    },
    dispose() {
      state.disposed = true
      state.started = false
      clearPending(state)
    }
  }
}

/** 绑定 Electron 主进程的网络与电源休眠事件，提供共享的周期调度工厂与退出解绑句柄。 */
export function createPeriodicRuntime(input: {
  readonly isOnline: () => boolean
  readonly powerMonitor: PowerMonitorLike
}): { readonly create: PeriodicTaskFactory; readonly dispose: () => void } {
  let suspended = false
  const onSuspend = (): void => void (suspended = true)
  const onResume = (): void => void (suspended = false)
  input.powerMonitor.on('suspend', onSuspend)
  input.powerMonitor.on('resume', onResume)
  return {
    create: (spec) =>
      createPeriodicTask(spec, { isOnline: input.isOnline, isSuspended: () => suspended }),
    dispose: () => {
      input.powerMonitor.off('suspend', onSuspend)
      input.powerMonitor.off('resume', onResume)
    }
  }
}
