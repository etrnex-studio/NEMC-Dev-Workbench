import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ok } from '@workbench/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryStore } from '../../../infra/json-store'
import type { TestingCtx } from '../testing.ctx'
import { emptySavesFile } from '../testing.schema'
import { createProjectStorage, createTestData } from './storage.service'

const P1 = '01M8730XEW4C865XVQ1J197WHP'
const P2 = '01M8730XEW4C865XVQ1J197WHQ'

let root: string
let other: string

async function saveDir(dir: string, sizes: { lane: number; logs: number }): Promise<void> {
  await mkdir(join(dir, 'lane'), { recursive: true })
  await mkdir(join(dir, 'logs'), { recursive: true })
  await writeFile(join(dir, 'lane', 'world.bin'), 'x'.repeat(sizes.lane))
  await writeFile(join(dir, 'logs', 'run.log'), 'x'.repeat(sizes.logs))
}

function ctxOf(live: boolean, publish = vi.fn()): TestingCtx {
  const deps = {
    storage: { root: async () => ok(root), overrides: async () => ({ [P2]: join(other, P2) }) },
    gameData: null,
    openStore: () => createMemoryStore(emptySavesFile()),
    mcdk: { cli: async () => ok({ laneRemove: async () => undefined }) },
    projects: { packsOf: async () => ok({ dir: root }) },
    publish
  }
  return {
    deps,
    registry: { hasLive: () => live, liveOf: () => undefined }
  } as unknown as TestingCtx
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nw-testdata-'))
  other = await mkdtemp(join(tmpdir(), 'nw-testdata-other-'))
  await saveDir(join(root, 'testing', P1, 's0123456789'), { lane: 10, logs: 5 })
  await saveDir(join(other, P2, 's0123456780'), { lane: 7, logs: 3 })
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
  await rm(other, { recursive: true, force: true })
})

describe('测试数据的整体统计与清理', () => {
  it('统计默认位置与单独指定位置的项目，清理全部运行日志', async () => {
    const data = createTestData(ctxOf(true))
    expect(await data.usage()).toEqual({ saves: 17, logs: 8 })
    expect(data.busy()).toBe(true)
    await data.cleanLogs()
    expect(await data.usage()).toEqual({ saves: 17, logs: 0 })
    expect(await readdir(join(other, P2, 's0123456780'))).toEqual(['lane'])
  })

  it('按项目清理日志与存档后推送 testing:changed 事件', async () => {
    const publish = vi.fn()
    const storage = createProjectStorage(ctxOf(false, publish))
    const logsDone = await storage.clean(P1, 'logs')
    expect(logsDone.kind).toBe('ok')
    expect(publish).toHaveBeenCalledWith('testing:changed', { projectId: P1 })

    publish.mockClear()
    const savesDone = await storage.clean(P1, 'saves')
    expect(savesDone.kind).toBe('ok')
    expect(publish).toHaveBeenCalledWith('testing:changed', { projectId: P1 })
  })

  it('并发 view（按项目）与 usage 复用在途 Promise', async () => {
    let releaseRoot: () => void = () => undefined
    const rootGate = new Promise<void>((resolve) => {
      releaseRoot = resolve
    })
    const rootSpy = vi.fn(async () => {
      await rootGate
      return ok(root)
    })
    const base = ctxOf(false)
    const ctx = {
      ...base,
      deps: {
        ...base.deps,
        storage: { ...base.deps.storage, root: rootSpy }
      }
    } as unknown as TestingCtx

    const storage = createProjectStorage(ctx)
    const data = createTestData(ctx)
    const v1 = storage.view(P1)
    const v2 = storage.view(P1)
    const u1 = data.usage()
    const u2 = data.usage()
    expect(v1).toBe(v2)
    expect(u1).toBe(u2)

    releaseRoot()
    const [rv1, rv2, ru1, ru2] = await Promise.all([v1, v2, u1, u2])
    expect(rootSpy).toHaveBeenCalledTimes(2)
    expect(rv1.kind === 'ok' && rv1.value.usage).toEqual({ saves: 10, logs: 5 })
    expect(rv2.kind === 'ok' && rv2.value.usage).toEqual({ saves: 10, logs: 5 })
    expect(ru1).toEqual({ saves: 17, logs: 8 })
    expect(ru2).toEqual({ saves: 17, logs: 8 })
  })
})
