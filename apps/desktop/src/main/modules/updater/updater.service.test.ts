import { describe, expect, it, vi } from 'vitest'
import type { UpdateStatus } from '../../../shared/dto/updater'
import type { AppUpdaterPort, FoundUpdate } from '../../infra/app-updater'
import type { Logger } from '../../infra/logger'
import { createUpdaterService, STARTUP_CHECK_DELAY_MS, type UpdaterDeps } from './updater.service'

/** 假的 electron-updater：检查结果与下载进度由测试指定。 */
function fakePort(options: {
  found?: FoundUpdate | null
  checkError?: Error
  progress?: number[]
}) {
  const calls = { check: 0, download: 0, install: 0 }
  const port: AppUpdaterPort = {
    async check() {
      calls.check += 1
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

function setup(backend: UpdaterDeps['backend'], autoCheck = true) {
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
    autoCheck: async () => autoCheck,
    changed: (status) => void published.push(status),
    schedule: (task, ms) => void tasks.push({ task, ms }),
    logger
  })
  return { service, published, tasks, warnings }
}

const FOUND: FoundUpdate = { version: '1.2.0', notes: '<p>修复<b>若干</b>问题</p>' }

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
  it('发现新版本：先推送检查中，再推送版本与纯文本的发布说明', async () => {
    const { port } = fakePort({ found: FOUND })
    const { service, published } = setup({ port })
    expect(service.status()).toEqual({ state: 'idle' })
    const status = await service.check()
    expect(status).toEqual({ state: 'available', version: '1.2.0', notes: '修复若干问题' })
    expect(published.map((s) => s.state)).toEqual(['checking', 'available'])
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
    const { service, tasks } = setup({ port }, false)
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

  it('下载时按整数百分比推送进度，完成后可以重启安装', async () => {
    const { port, calls } = fakePort({ found: FOUND, progress: [0.4, 12.3, 12.9, 57, 100] })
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
