import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ok } from '@workbench/shared'
import { createLevelDat, parseLevelDat } from '@workbench/workspace-core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TestLaunchInput } from '../../../../shared/dto/testing'
import { createJsonStore } from '../../../infra/json-store'
import { createRegistry } from '../logs/logs.registry'
import { worldDirOf } from '../testing.isolation'
import { pathsOf } from '../testing.paths'
import type { TestingDeps } from '../testing.ports'
import { emptySavesFile, savesFileSchema } from '../testing.schema'
import { saveTest } from './saves.save'

const PROJECT = '01M8730XEW4C865XVQ1J197WHP'
const EXTRA = '01M8730XEW4C865XVQ1J197WHQ'
const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }

function baseInput(overrides: Partial<TestLaunchInput> = {}): TestLaunchInput {
  return {
    projectId: PROJECT,
    saveId: null,
    name: '测试一',
    isolation: 'full',
    options: {
      gameMode: 'creative',
      worldType: 'flat',
      seed: 100,
      cheats: true,
      keepInventory: true,
      daylightCycle: true,
      weatherCycle: true
    },
    resetWorld: false,
    extraProjectIds: [],
    devpackPath: null,
    ...overrides
  }
}

describe('仅创建与编辑测试存档', () => {
  let root: string
  let projectDir: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nw-save-edit-'))
    projectDir = join(root, 'project')
    await mkdir(projectDir, { recursive: true })
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  async function makeCtx() {
    const publish = vi.fn()
    const deps = {
      storage: { root: async () => ok(join(root, 'store')), overrides: async () => ({}) },
      projects: {
        packsOf: async () => ok({ id: PROJECT, name: '项目', dir: projectDir, packs: [] })
      },
      publish,
      logger
    } as unknown as TestingDeps
    const paths = await pathsOf(deps)
    if (paths.kind !== 'ok') throw new Error('paths')
    const store = createJsonStore({
      file: paths.value.savesFile,
      schema: savesFileSchema,
      defaults: emptySavesFile,
      logger
    })
    const registry = createRegistry({
      cli: vi.fn(),
      publish,
      logger,
      onEnded: vi.fn()
    })
    return { deps, registry, store, paths: paths.value, publish }
  }

  it('支持仅创建存档且拒绝重名，未创建世界前编辑可修改全部可改项并锁定隔离方式', async () => {
    const ctx = await makeCtx()
    const created = await saveTest(ctx, baseInput())
    expect(created.kind).toBe('ok')
    if (created.kind !== 'ok') return
    expect(created.value.lastLaunchedAt).toBeNull()

    const dup = await saveTest(ctx, baseInput({ name: ' 测试一 ' }))
    expect(dup).toMatchObject({ kind: 'invalid', code: 'duplicate_name' })

    const edited = await saveTest(
      ctx,
      baseInput({
        saveId: created.value.id,
        name: '改名后',
        isolation: 'none',
        options: {
          gameMode: 'survival',
          worldType: 'infinite',
          seed: 999,
          cheats: false,
          keepInventory: false,
          daylightCycle: false,
          weatherCycle: false
        },
        extraProjectIds: [EXTRA],
        devpackPath: 'D:/devpacks/3.10'
      })
    )
    expect(edited.kind).toBe('ok')
    if (edited.kind !== 'ok') return
    expect(edited.value.isolation).toBe('full')
    expect(edited.value.name).toBe('改名后')
    expect(edited.value.options).toMatchObject({
      gameMode: 'survival',
      worldType: 'infinite',
      seed: 999,
      cheats: false
    })
    expect(edited.value.extraProjectIds).toEqual([EXTRA])
    expect(edited.value.devpackPath).toBe('D:/devpacks/3.10')
  })

  it('世界已创建时锁定世界类型与种子，并同步修改 level.dat 与 levelname.txt', async () => {
    const ctx = await makeCtx()
    const created = await saveTest(ctx, baseInput())
    if (created.kind !== 'ok') throw new Error('create failed')
    const worldDir = worldDirOf(ctx.paths, created.value)
    if (!worldDir) throw new Error('worldDir')
    await mkdir(worldDir, { recursive: true })
    const initialDat = createLevelDat({
      name: '测试一',
      gameType: 1,
      difficulty: 1,
      generator: 2,
      seed: 100n,
      cheats: true,
      now: 1
    })
    await writeFile(join(worldDir, 'level.dat'), initialDat)
    await writeFile(join(worldDir, 'levelname.txt'), '测试一', 'utf8')

    const edited = await saveTest(
      ctx,
      baseInput({
        saveId: created.value.id,
        name: '生存测试',
        options: {
          gameMode: 'survival',
          worldType: 'infinite',
          seed: 999,
          cheats: false,
          keepInventory: false,
          daylightCycle: false,
          weatherCycle: false
        }
      })
    )
    expect(edited.kind).toBe('ok')
    if (edited.kind !== 'ok') return
    expect(edited.value.options.worldType).toBe('flat')
    expect(edited.value.options.seed).toBe(100)
    expect(edited.value.options.gameMode).toBe('survival')

    const parsed = parseLevelDat(new Uint8Array(await readFile(join(worldDir, 'level.dat'))))
    expect(parsed).toMatchObject({
      name: '生存测试',
      gameType: 0,
      cheats: false,
      rules: { keepinventory: false, dodaylightcycle: false, doweathercycle: false }
    })
    expect(await readFile(join(worldDir, 'levelname.txt'), 'utf8')).toBe('生存测试')
  })

  it('地图项目或运行中的存档拒绝编辑', async () => {
    const ctx = await makeCtx()
    const created = await saveTest(ctx, baseInput())
    if (created.kind !== 'ok') throw new Error('create failed')

    ctx.registry.addLive({
      id: 'i1',
      kind: 'live',
      projectId: PROJECT,
      projectName: '项目',
      saveId: created.value.id,
      saveName: created.value.name,
      startedAt: 1,
      target: null,
      writer: null
    })
    const running = await saveTest(ctx, baseInput({ saveId: created.value.id, name: '新名' }))
    expect(running).toMatchObject({ kind: 'invalid', code: 'save_running' })

    const ctx2 = await makeCtx()
    const created2 = await saveTest(ctx2, baseInput({ name: '地图存档' }))
    if (created2.kind !== 'ok') throw new Error('create2 failed')
    await writeFile(join(projectDir, 'level.dat'), 'dummy')
    const mapEdit = await saveTest(ctx2, baseInput({ saveId: created2.value.id, name: '新名' }))
    expect(mapEdit).toMatchObject({ kind: 'invalid', code: 'map_save_readonly' })
  })
})
