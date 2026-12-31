import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isOk, ok } from '@workbench/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStorageService, type StorageDeps } from './storage.service'
import { isWithin } from './storage.paths'

let base: string
let library: string

function deps(over: Partial<StorageDeps> = {}) {
  const settings = { storageRoot: null as string | null }
  let chosen = ''
  const value: StorageDeps = {
    settings: {
      get: async () => settings,
      update: async (patch) => void Object.assign(settings, patch)
    },
    libraryRoot: async () => ok(library),
    chooseDir: async () => ok(chosen),
    openPath: async () => undefined,
    testData: {
      usage: async () => ({ saves: 1, logs: 2 }),
      cleanLogs: async () => undefined,
      busy: () => false
    },
    movable: ['testing', 'toolkits'],
    toolkitsDir: 'toolkits',
    appLogsDir: join(base, 'app-logs'),
    cacheDirs: async () => [],
    chromiumCache: { size: async () => 0, clear: async () => undefined },
    currentAppLog: () => 'main-today.log',
    ...over
  }
  return { value, settings, choose: (dir: string) => void (chosen = dir) }
}

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'nw-storage-'))
  library = join(base, 'library')
  await mkdir(join(library, 'testing', 'P'), { recursive: true })
  await mkdir(join(library, 'toolkits', 'tracy'), { recursive: true })
  await writeFile(join(library, 'toolkits', 'tracy', 'x.exe'), 'abc')
})
afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('存储位置', () => {
  it('迁移测试数据与开发套件，记下新位置；迁回资源库时记为默认', async () => {
    const { value, settings, choose } = deps()
    const service = createStorageService(value)
    const target = join(base, 'testing-new')
    choose(target)
    const moved = await service.chooseRoot()
    expect(isOk(moved) && moved.value).toMatchObject({ root: target, custom: true })
    expect((await readdir(target)).sort()).toEqual(['testing', 'toolkits'])
    expect(settings.storageRoot).toBe(target)
    expect(isOk(moved) && moved.value.usage).toMatchObject({ saves: 1, logs: 2, toolkits: 3 })
    const back = await service.resetRoot()
    expect(isOk(back) && back.value.custom).toBe(false)
    expect(settings.storageRoot).toBeNull()
  })

  it('不能迁到原来的测试数据目录里面；有测试在运行时不迁移', async () => {
    const { value, choose } = deps()
    choose(join(library, 'testing', 'inner'))
    const nested = await createStorageService(value).chooseRoot()
    expect(!isOk(nested) && nested.code).toBe('nested')
    const busy = deps({
      testData: {
        usage: async () => ({ saves: 0, logs: 0 }),
        cleanLogs: async () => undefined,
        busy: () => true
      }
    })
    const refused = await createStorageService(busy.value).chooseRoot()
    expect(!isOk(refused) && refused.code).toBe('tests_running')
  })

  it('有插件任务或工作进程运行时标记忙碌并拒绝迁移', async () => {
    const busy = deps({ pluginsBusy: () => true })
    const service = createStorageService(busy.value)
    const ov = await service.overview()
    expect(isOk(ov) && ov.value.busy).toBe(true)
    const refused = await service.chooseRoot()
    expect(!isOk(refused) && refused.code).toBe('plugins_busy')
    const refusedReset = await service.resetRoot()
    expect(!isOk(refusedReset) && refusedReset.code).toBe('plugins_busy')
  })

  it('并发 overview 请求复用在途 Promise，清理后重新计算最新占用', async () => {
    let releaseUsage: () => void = () => undefined
    const usageGate = new Promise<void>((resolve) => {
      releaseUsage = resolve
    })
    let usageCalls = 0
    const usageFn = vi.fn(async () => {
      usageCalls += 1
      if (usageCalls === 1) await usageGate
      return { saves: 10, logs: usageCalls === 1 ? 5 : 0 }
    })
    const { value } = deps({
      testData: {
        usage: usageFn,
        cleanLogs: async () => undefined,
        busy: () => false
      }
    })
    const service = createStorageService(value)

    const p1 = service.overview()
    const p2 = service.overview()
    expect(p1).toBe(p2)
    releaseUsage()
    const [r1, r2] = await Promise.all([p1, p2])
    expect(usageFn).toHaveBeenCalledTimes(1)
    expect(isOk(r1) && r1.value.usage.logs).toBe(5)
    expect(isOk(r2) && r2.value.usage.logs).toBe(5)

    const cleaned = await service.clean('logs')
    expect(usageFn).toHaveBeenCalledTimes(2)
    expect(isOk(cleaned) && cleaned.value.usage.logs).toBe(0)
  })
})

describe('isWithin', () => {
  it('比较路径段，而不是字符串前缀', () => {
    expect(isWithin(join(base, 'testing'), join(base, 'testing', 'a'))).toBe(true)
    expect(isWithin(join(base, 'testing'), join(base, 'testing'))).toBe(true)
    expect(isWithin(join(base, 'testing'), join(base, 'testing-new'))).toBe(false)
  })
})
