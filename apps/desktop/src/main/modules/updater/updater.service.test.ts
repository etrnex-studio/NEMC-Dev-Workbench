import { describe, expect, it, vi } from 'vitest'
import { releaseChannelOf, type UpdateStatus } from '../../../shared/dto/updater'
import type { AppUpdaterPort, FoundUpdate, UpdateCheckOptions } from '../../infra/app-updater'
import type { Logger } from '../../infra/logger'
import { createUpdaterService, STARTUP_CHECK_DELAY_MS, type UpdaterDeps } from './updater.service'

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
  const tasks: { task: () => void; ms: number }[] = []
  const warnings: string[] = []
  const logger: Logger = {
    debug() {},
    info() {},
    warn: (_scope, message) => void warnings.push(message),
    error() {}
  }
  const service = createUpdaterService({
    backend,
    autoCheck: async () => opts?.autoCheck ?? true,
    allowPrerelease: async () => opts?.prerelease ?? false,
    changed: (status) => void published.push(status),
    schedule: (task, ms) => void tasks.push({ task, ms }),
    logger
  })
  return { service, published, tasks, warnings }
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

describe('启动后的自动检查', () => {
  it('按设置在启动后延时检查一次', async () => {
    const { port, calls } = fakePort({ found: FOUND })
    const { service, tasks } = setup({ port })
    service.start()
    expect(tasks.map((t) => t.ms)).toEqual([STARTUP_CHECK_DELAY_MS])
    expect(calls.check).toBe(0)
    tasks[0]?.task()
    await vi.waitFor(() => expect(service.status().state).toBe('available'))
  })

  it('关闭自动检查时不检查', async () => {
    const { port, calls } = fakePort({ found: FOUND })
    const { service, tasks } = setup({ port }, { autoCheck: false })
    service.start()
    tasks[0]?.task()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(calls.check).toBe(0)
    expect(service.status()).toEqual({ state: 'idle' })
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
