import { describe, expect, it, vi } from 'vitest'
import { releaseChannelOf, type UpdateStatus } from '../../../shared/dto/updater'
import type { AppUpdaterPort, FoundUpdate, UpdateCheckOptions } from '../../infra/app-updater'
import type { Logger } from '../../infra/logger'
import {
  createPeriodicTask,
  type PeriodicTaskFactory,
  type PeriodicTimer
} from '../../infra/periodic-task'
import {
  createUpdaterService,
  PERIODIC_CHECK_INTERVAL_MS,
  STARTUP_CHECK_DELAY_MS,
  type UpdaterDeps
} from './updater.service'

/** 假的 electron-updater：检查结果与下载进度由测试指定。 */
function fakePort(options: {
  found?: FoundUpdate | null
  checkError?: Error
  progress?: number[]
}) {
  const calls = { check: 0, download: 0, install: 0, checkOptions: [] as UpdateCheckOptions[] }
  const port: AppUpdaterPort = {
    async check(checkOptions) {
      calls.check += 1
      calls.checkOptions.push(checkOptions)
      if (options.checkError) throw options.checkError
      return options.found ?? null
    },
    async download(onProgress) {
      calls.download += 1
      for (const percent of options.progress ?? []) onProgress(percent)
    },
    install: () => void (calls.install += 1)
  }
  return { port, calls }
}

function setup(
  backend: UpdaterDeps['backend'],
  opts?: { autoCheck?: boolean; prerelease?: boolean }
) {
  const published: UpdateStatus[] = []
  const timers: { task: () => void; ms: number; cleared: boolean }[] = []
  const warnings: string[] = []
  let autoCheckEnabled = opts?.autoCheck ?? true
  const logger: Logger = {
    debug() {},
    info() {},
    warn: (_scope, message) => void warnings.push(message),
    error() {}
  }
  const createPeriodic: PeriodicTaskFactory = (spec) =>
    createPeriodicTask(spec, {
      setTimer: (task, ms) => {
        const entry = { task, ms, cleared: false, unref: () => undefined }
        timers.push(entry)
        return entry
      },
      clearTimer: (timer: PeriodicTimer) => {
        ;(timer as { cleared: boolean }).cleared = true
      }
    })
  const service = createUpdaterService({
    backend,
    autoCheck: async () => autoCheckEnabled,
    allowPrerelease: async () => opts?.prerelease ?? false,
    changed: (status) => void published.push(status),
    createPeriodic,
    logger
  })
  const activeTimers = () => timers.filter((t) => !t.cleared)
  const fireTimer = async () => {
    const latest = activeTimers().at(-1)
    if (!latest) throw new Error('no active timer')
    latest.cleared = true
    latest.task()
    await Promise.resolve()
    await Promise.resolve()
  }
  return {
    service,
    published,
    tasks: timers,
    activeTimers,
    fireTimer,
    setAutoCheck: (v: boolean) => void (autoCheckEnabled = v),
    warnings
  }
}

const FOUND: FoundUpdate = {
  version: '1.2.0',
  releaseName: 'v1.2.0 正式版',
  releaseDate: '2026-11-29T10:00:00.000Z',
  notes: '<h2>更新内容</h2><ul><li>修复<strong>若干</strong>问题</li></ul>'
}

describe('版本渠道判定', () => {
  it('区分稳定版与各类预发布版本', () => {
    expect(releaseChannelOf('1.2.0')).toBe('stable')
    expect(releaseChannelOf('v1.2.0')).toBe('stable')
    expect(releaseChannelOf('1.2.0-alpha.1')).toBe('alpha')
    expect(releaseChannelOf('1.2.0-beta.2')).toBe('beta')
    expect(releaseChannelOf('1.2.0-rc.1')).toBe('rc')
    expect(releaseChannelOf('1.2.0-preview.1')).toBe('prerelease')
  })
})

describe('不可用时', () => {
  it('开发模式与其他系统只给出原因，不检查也不安排自动检查', async () => {
    const { service, published, tasks } = setup({ unsupported: 'dev' })
    expect(service.status()).toEqual({ state: 'unsupported', reason: 'dev' })
    expect(await service.check()).toEqual({ state: 'unsupported', reason: 'dev' })
    service.start()
    expect(tasks).toEqual([])
    expect(published).toEqual([])
    expect(await service.download()).toMatchObject({ code: 'update_not_available' })
    expect(service.install()).toMatchObject({ code: 'update_not_downloaded' })
  })
})

describe('检查更新', () => {
  it('发现新版本：先推送检查中，再推送版本与 Markdown 发布说明', async () => {
    const { port, calls } = fakePort({ found: FOUND })
    const { service, published } = setup({ port })
    expect(service.status()).toEqual({ state: 'idle' })
    const status = await service.check()
    expect(calls.checkOptions).toEqual([{ allowPrerelease: false }])
    expect(status).toEqual({
      state: 'available',
      version: '1.2.0',
      releaseName: 'v1.2.0 正式版',
      releaseDate: '2026-11-29T10:00:00.000Z',
      notes: '## 更新内容\n\n- 修复**若干**问题'
    })
    expect(published.map((s) => s.state)).toEqual(['checking', 'available'])
  })

  it('未开启接收测试版时忽略预发布版本，开启后正常接收', async () => {
    const beta: FoundUpdate = { version: '1.3.0-beta.1', notes: '- 测试特性' }
    const blocked = setup({ port: fakePort({ found: beta }).port }, { prerelease: false })
    expect(await blocked.service.check()).toEqual({ state: 'not-available' })

    const allowedPort = fakePort({ found: beta })
    const allowed = setup({ port: allowedPort.port }, { prerelease: true })
    expect(await allowed.service.check()).toEqual({
      state: 'available',
      version: '1.3.0-beta.1',
      notes: '- 测试特性'
    })
    expect(allowedPort.calls.checkOptions).toEqual([{ allowPrerelease: true }])
  })

  it('没有新版本时为 not-available', async () => {
    const { port } = fakePort({ found: null })
    const { service } = setup({ port })
    expect(await service.check()).toEqual({ state: 'not-available' })
  })

  it('检查失败（例如发布页 404）只变成 error 状态并写日志', async () => {
    const { port } = fakePort({ checkError: new Error('HttpError: 404\nheaders...') })
    const { service, warnings } = setup({ port })
    expect(await service.check()).toEqual({ state: 'error', code: 'update_check_failed' })
    expect(warnings).toEqual(['检查更新失败：HttpError: 404'])
  })

  it('检查中再次调用时共用同一次检查', async () => {
    const { port, calls } = fakePort({ found: null })
    const { service } = setup({ port })
    await Promise.all([service.check(), service.check()])
    expect(calls.check).toBe(1)
  })
})

describe('启动后与周期自动检查', () => {
  it('启动后延时 10 秒检查，随后每 10 分钟静默检查；结果未变不重复广播且不闪烁 checking', async () => {
    const { port, calls } = fakePort({ found: FOUND })
    const { service, published, activeTimers, fireTimer } = setup({ port })
    service.start()
    expect(activeTimers().map((t) => t.ms)).toEqual([STARTUP_CHECK_DELAY_MS])
    expect(calls.check).toBe(0)

    await fireTimer()
    await vi.waitFor(() =>
      expect(activeTimers().map((t) => t.ms)).toEqual([PERIODIC_CHECK_INTERVAL_MS])
    )
    expect(service.status().state).toBe('available')
    expect(published.map((s) => s.state)).toEqual(['available'])

    // 下一周期结果相同：不再重复推送事件，也不闪 checking
    await fireTimer()
    await vi.waitFor(() => expect(calls.check).toBe(2))
    await vi.waitFor(() =>
      expect(activeTimers().map((t) => t.ms)).toEqual([PERIODIC_CHECK_INTERVAL_MS])
    )
    expect(published.map((s) => s.state)).toEqual(['available'])

    service.dispose()
    expect(activeTimers()).toEqual([])
  })

  it('后台检查遇到异常时不覆盖已有 available 状态并自动退避，手动检查成功后重置间隔', async () => {
    let failNext = false
    const port: AppUpdaterPort = {
      async check() {
        if (failNext) throw new Error('HttpError: 503')
        return FOUND
      },
      async download() {},
      install: () => undefined
    }
    const { service, published, activeTimers, fireTimer, warnings } = setup({ port })
    service.start()
    await fireTimer()
    await vi.waitFor(() =>
      expect(activeTimers().map((t) => t.ms)).toEqual([PERIODIC_CHECK_INTERVAL_MS])
    )
    expect(service.status().state).toBe('available')

    failNext = true
    await fireTimer()
    await vi.waitFor(() => expect(warnings.length).toBe(1))
    await vi.waitFor(() =>
      expect(activeTimers().map((t) => t.ms)).toEqual([PERIODIC_CHECK_INTERVAL_MS])
    )
    expect(service.status().state).toBe('available')
    expect(published.map((s) => s.state)).toEqual(['available'])

    // 连续第二次失败指数退避为 20 分钟
    await fireTimer()
    await vi.waitFor(() => expect(warnings.length).toBe(2))
    await vi.waitFor(() =>
      expect(activeTimers().map((t) => t.ms)).toEqual([PERIODIC_CHECK_INTERVAL_MS * 2])
    )

    // 手动检查成功后重置退避回到 10 分钟
    failNext = false
    await service.check()
    expect(activeTimers().map((t) => t.ms)).toEqual([PERIODIC_CHECK_INTERVAL_MS])
    service.dispose()
  })

  it('关闭自动检查时跳过请求但保持排期，重新开启后下周期恢复检查', async () => {
    const { port, calls } = fakePort({ found: FOUND })
    const { service, activeTimers, fireTimer, setAutoCheck } = setup({ port }, { autoCheck: false })
    service.start()
    await fireTimer()
    await vi.waitFor(() =>
      expect(activeTimers().map((t) => t.ms)).toEqual([PERIODIC_CHECK_INTERVAL_MS])
    )
    expect(calls.check).toBe(0)
    expect(service.status()).toEqual({ state: 'idle' })

    setAutoCheck(true)
    await fireTimer()
    await vi.waitFor(() => expect(service.status().state).toBe('available'))
    expect(calls.check).toBe(1)
    service.dispose()
  })

  it('静默周期检查在途时开始下载不会被回包覆盖，手动检查汇入在途静默检查失败会发布 error', async () => {
    let resolveSecond!: (v: FoundUpdate | null) => void
    let checkCount = 0
    const port: AppUpdaterPort = {
      async check() {
        checkCount += 1
        if (checkCount === 1) return FOUND
        return new Promise<FoundUpdate | null>((r) => (resolveSecond = r))
      },
      async download() {},
      install: () => undefined
    }
    const { service, activeTimers, fireTimer } = setup({ port })
    service.start()
    await fireTimer()
    await vi.waitFor(() => expect(service.status().state).toBe('available'))
    await vi.waitFor(() => expect(activeTimers()).toHaveLength(1))

    // 触发第二次静默检查（挂起在途），期间用户点击下载完成 -> 回包不得把 downloaded 覆盖回 not-available
    void fireTimer()
    await vi.waitFor(() => expect(checkCount).toBe(2))
    await service.download()
    expect(service.status().state).toBe('downloaded')
    resolveSecond(null)
    await new Promise((r) => setTimeout(r, 10))
    expect(service.status().state).toBe('downloaded')
    service.dispose()

    // 手动检查汇入在途静默检查且失败 -> 晋升为交互式检查并发布 error
    let rejectInflight!: (e: Error) => void
    const failingPort: AppUpdaterPort = {
      check: () => new Promise<FoundUpdate | null>((_res, rej) => (rejectInflight = rej)),
      async download() {},
      install: () => undefined
    }
    const s2 = setup({ port: failingPort })
    s2.service.start()
    void s2.fireTimer()
    await vi.waitFor(() => expect(typeof rejectInflight).toBe('function'))
    const manual = s2.service.check()
    rejectInflight(new Error('network error'))
    expect(await manual).toEqual({ state: 'error', code: 'update_check_failed' })
    s2.service.dispose()
  })
})

describe('下载与安装', () => {
  it('发现新版本之前不能下载，下载完成之前不能安装', async () => {
    const { port, calls } = fakePort({ found: FOUND })
    const { service } = setup({ port })
    expect(await service.download()).toMatchObject({
      kind: 'invalid',
      code: 'update_not_available'
    })
    await service.check()
    expect(service.install()).toMatchObject({ kind: 'invalid', code: 'update_not_downloaded' })
    expect(calls.install).toBe(0)
  })

  it('下载时按整数百分比推送进度并保留版本元信息，完成后可以重启安装', async () => {
    const simple: FoundUpdate = { version: '1.2.0', notes: null }
    const { port, calls } = fakePort({ found: simple, progress: [0.4, 12.3, 12.9, 57, 100] })
    const { service, published } = setup({ port })
    await service.check()
    published.length = 0
    expect(await service.download()).toEqual({
      kind: 'ok',
      value: { state: 'downloaded', version: '1.2.0' }
    })
    expect(published).toEqual([
      { state: 'downloading', version: '1.2.0', percent: 0 },
      { state: 'downloading', version: '1.2.0', percent: 12 },
      { state: 'downloading', version: '1.2.0', percent: 57 },
      { state: 'downloading', version: '1.2.0', percent: 100 },
      { state: 'downloaded', version: '1.2.0' }
    ])
    expect(await service.check()).toEqual({ state: 'downloaded', version: '1.2.0' })
    expect(service.install()).toEqual({ kind: 'ok', value: null })
    expect(calls.install).toBe(1)
  })

  it('下载失败变成 error 状态', async () => {
    const { port } = fakePort({ found: FOUND })
    port.download = async () => {
      throw new Error('net::ERR_CONNECTION_RESET')
    }
    const { service, warnings } = setup({ port })
    await service.check()
    expect(await service.download()).toEqual({
      kind: 'ok',
      value: { state: 'error', code: 'update_download_failed' }
    })
    expect(warnings).toEqual(['下载更新失败：net::ERR_CONNECTION_RESET'])
  })

  it('下载中再次请求时共用同一次下载', async () => {
    const { port, calls } = fakePort({ found: FOUND, progress: [50] })
    const { service } = setup({ port })
    await service.check()
    await Promise.all([service.download(), service.download()])
    expect(calls.download).toBe(1)
  })
})
