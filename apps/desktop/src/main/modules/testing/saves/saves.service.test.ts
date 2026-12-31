import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ok } from '@workbench/shared'
import type { McdkStatus } from '../../../../shared/dto/mcdk'
import { createRegistry } from '../logs/logs.registry'
import type { TestingDeps } from '../testing.ports'
import { createSavesService } from './saves.service'

const MCDK_OK: McdkStatus = {
  state: 'found',
  path: 'C:\\MCDevTools\\mcdk.exe',
  source: 'scanned',
  version: '1.6.5',
  minimumVersion: '1.6.5',
  customPath: null,
  lane: true,
  profiler: true
}

const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }

describe('saves.service overview', () => {
  let root: string
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nw-saves-svc-'))
  })
  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('并行执行 mcdk.status、devpacks.defaultVersion、projectFacts 与 mcdk.launch', async () => {
    let inflight = 0
    let maxInflight = 0
    const track = async <T>(value: T): Promise<T> => {
      inflight += 1
      maxInflight = Math.max(maxInflight, inflight)
      await new Promise((r) => setTimeout(r, 20))
      inflight -= 1
      return value
    }

    const deps = {
      platform: 'win32',
      storage: { root: async () => ok(join(root, 'store')), overrides: async () => ({}) },
      openStore: () => ({ read: async () => ({ version: 2, saves: [] }) }),
      projects: {
        packsOf: vi.fn(() =>
          track(ok({ id: 'p1', name: '项目', dir: join(root, 'proj'), packs: [] }))
        )
      },
      devpacks: {
        defaultVersion: vi.fn(() => track(null)),
        command: vi.fn()
      },
      mcdk: {
        status: vi.fn(() => track(MCDK_OK)),
        cli: vi.fn(),
        launch: vi.fn(() => track({ config: {}, hotReload: false, background: false }))
      },
      publish: vi.fn(),
      openPath: vi.fn(),
      openLogWindow: vi.fn(),
      freePort: async () => 19133,
      logger
    } as unknown as TestingDeps

    const registry = createRegistry({
      cli: vi.fn(),
      publish: vi.fn(),
      logger,
      onEnded: vi.fn()
    })
    const service = createSavesService({ deps, registry })
    const res = await service.overview('p1')
    expect(res.kind).toBe('ok')
    expect(maxInflight).toBeGreaterThanOrEqual(4)
  })
})
