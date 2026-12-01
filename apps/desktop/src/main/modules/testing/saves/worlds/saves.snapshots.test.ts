import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isOk, ok } from '@workbench/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryStore } from '../../../../infra/json-store'
import { worldDirOf } from '../../testing.isolation'
import { pathsOf, type TestingPaths } from '../../testing.paths'
import type { TestingDeps } from '../../testing.ports'
import { emptySavesFile, type TestSave } from '../../testing.schema'
import {
  copyName,
  copySave,
  createSnapshot,
  listSnapshots,
  restoreSnapshot
} from './saves.snapshots'

const save: TestSave = {
  id: 's0123456789',
  projectId: '01M8730XEW4C865XVQ1J197WHP',
  name: '冒烟测试',
  isolation: 'full',
  options: {
    gameMode: 'creative',
    worldType: 'flat',
    seed: null,
    cheats: true,
    keepInventory: true,
    daylightCycle: true,
    weatherCycle: true
  },
  resetWorld: false,
  devpackVersion: null,
  devpackPath: null,
  extraProjectIds: [],
  createdAt: 1,
  lastLaunchedAt: null,
  lastError: null
}

let root: string
let paths: TestingPaths
let world: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nw-snapshots-'))
  const deps = {
    storage: { root: async () => ok(root), overrides: async () => ({}) },
    gameData: null
  }
  const opened = await pathsOf(deps as unknown as TestingDeps)
  if (!isOk(opened)) throw new Error('paths')
  paths = opened.value
  world = worldDirOf(paths, save) ?? ''
  await mkdir(world, { recursive: true })
  await writeFile(join(world, 'level.dat'), 'v1')
})
afterEach(async () => {
  vi.useRealTimers()
  await rm(root, { recursive: true, force: true })
})

describe('快照', () => {
  it('拍快照、恢复，超出保留数时删最早的', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 26, 10, 0, 0))
    for (let i = 0; i < 11; i += 1) {
      expect(isOk(await createSnapshot(paths, save))).toBe(true)
      vi.setSystemTime(Date.now() + 1000)
    }
    const list = await listSnapshots(paths, save)
    expect(list).toHaveLength(10)
    expect(list[0]?.id).toBe('20261126-100010')
    await writeFile(join(world, 'level.dat'), 'v2')
    expect(isOk(await restoreSnapshot(paths, save, list[0]?.id ?? ''))).toBe(true)
    expect(await readFile(join(world, 'level.dat'), 'utf8')).toBe('v1')
    expect(isOk(await restoreSnapshot(paths, save, '../../x'))).toBe(false)
  })

  it('同秒连续拍快照不会互相覆盖', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 26, 12, 0, 0))
    expect(isOk(await createSnapshot(paths, save))).toBe(true)
    await writeFile(join(world, 'level.dat'), 'v2')
    expect(isOk(await createSnapshot(paths, save))).toBe(true)
    const list = await listSnapshots(paths, save)
    expect(list).toHaveLength(2)
    expect(list[0]?.id).not.toBe(list[1]?.id)
  })
})

describe('复制存档', () => {
  it('副本带后缀、重名时加序号，并带上世界', async () => {
    const store = createMemoryStore({ ...emptySavesFile(), saves: [save] })
    const copied = await copySave(paths, store, { save, suffix: '副本' })
    expect(isOk(copied) && copied.value.name).toBe('冒烟测试 副本')
    const copy = isOk(copied) ? copied.value : save
    expect(await readFile(join(worldDirOf(paths, copy) ?? '', 'level.dat'), 'utf8')).toBe('v1')
    const saves = (await store.read()).saves
    expect(copyName(saves, { save, suffix: '副本' })).toBe('冒烟测试 副本 2')
  })
})
