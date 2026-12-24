import { describe, expect, it, vi } from 'vitest'
import { createPeriodicTask, nextPeriodicDelay, type PeriodicOutcome } from './periodic-task'

function fakeTimers() {
  let nextId = 1
  const queue: { id: number; task: () => void; ms: number; cleared: boolean }[] = []
  return {
    queue,
    active: () => queue.filter((q) => !q.cleared),
    setTimer: (task: () => void, ms: number) => {
      const entry = { id: nextId++, task, ms, cleared: false, unref: () => undefined }
      queue.push(entry)
      return entry
    },
    clearTimer: (timer: object) => {
      const entry = timer as { cleared: boolean }
      entry.cleared = true
    },
    async fireLatest() {
      const latest = queue.filter((q) => !q.cleared).at(-1)
      if (!latest) throw new Error('no active timer')
      latest.cleared = true
      latest.task()
      await Promise.resolve()
      await Promise.resolve()
    }
  }
}

describe('nextPeriodicDelay', () => {
  it('按 ok/skip/error/rate_limited 正确计算退避间隔并封顶', () => {
    const intervalMs = 10 * 60_000
    const maxBackoffMs = 60 * 60_000
    expect(nextPeriodicDelay({ outcome: 'ok', failures: 2, intervalMs, maxBackoffMs })).toEqual({
      delayMs: intervalMs,
      failures: 0
    })
    expect(nextPeriodicDelay({ outcome: 'skip', failures: 1, intervalMs, maxBackoffMs })).toEqual({
      delayMs: intervalMs,
      failures: 1
    })
    expect(nextPeriodicDelay({ outcome: 'error', failures: 0, intervalMs, maxBackoffMs })).toEqual({
      delayMs: intervalMs,
      failures: 1
    })
    expect(nextPeriodicDelay({ outcome: 'error', failures: 1, intervalMs, maxBackoffMs })).toEqual({
      delayMs: 2 * intervalMs,
      failures: 2
    })
    expect(nextPeriodicDelay({ outcome: 'error', failures: 2, intervalMs, maxBackoffMs })).toEqual({
      delayMs: 4 * intervalMs,
      failures: 3
    })
    expect(nextPeriodicDelay({ outcome: 'error', failures: 3, intervalMs, maxBackoffMs })).toEqual({
      delayMs: maxBackoffMs,
      failures: 4
    })
    expect(
      nextPeriodicDelay({ outcome: 'rate_limited', failures: 0, intervalMs, maxBackoffMs })
    ).toEqual({ delayMs: maxBackoffMs, failures: 3 })
  })
})

describe('createPeriodicTask', () => {
  it('先按启动延迟触发，再按固定周期串行调度，不重叠且可干净销毁', async () => {
    const timers = fakeTimers()
    let calls = 0
    const task = createPeriodicTask(
      {
        initialDelayMs: 8_000,
        intervalMs: 600_000,
        run: async () => {
          calls += 1
          return 'ok'
        }
      },
      { setTimer: timers.setTimer, clearTimer: timers.clearTimer }
    )

    task.start()
    task.start()
    expect(timers.active().map((t) => t.ms)).toEqual([8_000])

    await timers.fireLatest()
    expect(calls).toBe(1)
    expect(timers.active().map((t) => t.ms)).toEqual([600_000])

    await timers.fireLatest()
    expect(calls).toBe(2)
    expect(timers.active().map((t) => t.ms)).toEqual([600_000])

    task.dispose()
    expect(timers.active()).toEqual([])
  })

  it('离线或休眠时跳过执行但不累计失败退避', async () => {
    const timers = fakeTimers()
    let online = false
    let suspended = false
    const run = vi.fn(async (): Promise<PeriodicOutcome> => 'ok')
    const task = createPeriodicTask(
      { initialDelayMs: 1000, intervalMs: 600_000, run },
      {
        setTimer: timers.setTimer,
        clearTimer: timers.clearTimer,
        isOnline: () => online,
        isSuspended: () => suspended
      }
    )

    task.start()
    await timers.fireLatest()
    expect(run).not.toHaveBeenCalled()
    expect(timers.active().map((t) => t.ms)).toEqual([600_000])

    online = true
    suspended = true
    await timers.fireLatest()
    expect(run).not.toHaveBeenCalled()

    suspended = false
    await timers.fireLatest()
    expect(run).toHaveBeenCalledTimes(1)
    task.dispose()
  })

  it('连续失败与限流自动退避，外部 noteActivity 清零退避并重置下一次间隔', async () => {
    const timers = fakeTimers()
    const outcomes: PeriodicOutcome[] = ['error', 'error', 'rate_limited', 'ok']
    const run = vi.fn(async () => outcomes.shift() ?? 'ok')
    const task = createPeriodicTask(
      { initialDelayMs: 10_000, intervalMs: 600_000, maxBackoffMs: 3_600_000, run },
      { setTimer: timers.setTimer, clearTimer: timers.clearTimer }
    )

    task.start()
    await timers.fireLatest()
    expect(timers.active().map((t) => t.ms)).toEqual([600_000])

    await timers.fireLatest()
    expect(timers.active().map((t) => t.ms)).toEqual([1_200_000])

    await timers.fireLatest()
    expect(timers.active().map((t) => t.ms)).toEqual([3_600_000])

    task.noteActivity()
    expect(timers.active().map((t) => t.ms)).toEqual([600_000])

    await timers.fireLatest()
    expect(timers.active().map((t) => t.ms)).toEqual([600_000])
    task.dispose()
  })

  it('执行期间被 dispose 后不再继续排期', async () => {
    const timers = fakeTimers()
    let finish!: () => void
    const task = createPeriodicTask(
      {
        initialDelayMs: 1000,
        intervalMs: 600_000,
        run: () =>
          new Promise<PeriodicOutcome>((resolve) => {
            finish = () => resolve('ok')
          })
      },
      { setTimer: timers.setTimer, clearTimer: timers.clearTimer }
    )

    task.start()
    await timers.fireLatest()
    task.dispose()
    finish()
    await Promise.resolve()
    await Promise.resolve()
    expect(timers.active()).toEqual([])
  })
})
