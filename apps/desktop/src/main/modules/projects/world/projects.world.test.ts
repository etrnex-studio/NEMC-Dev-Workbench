import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { isOk } from '@workbench/shared'
import { parseLevelDat } from '@workbench/workspace-core'
import { worldUpdateSchema } from '../projects.schema'
import type { ProjectsService } from '../projects.service'
import { cleanupTemps, exists, setup } from '../__fixtures__/service-setup'

afterEach(cleanupTemps)

const SETTINGS = { gameType: 1, difficulty: 2, generator: 2, seed: '42', cheats: true } as const

async function createMap(service: ProjectsService, type: 'map' | 'lobby' = 'map') {
  const made = await service.create({
    name: '空白地图',
    description: '',
    type,
    namespace: 'demo',
    includeBehavior: true,
    includeResource: true,
    initGit: false,
    world: SETTINGS
  })
  if (!isOk(made)) throw new Error(made.message)
  return made.value
}

const listOf = async (dir: string, kind: 'behavior' | 'resource') =>
  JSON.parse(await readFile(join(dir, `world_${kind}_packs.json`), 'utf8')) as {
    pack_id: string
    type: string
  }[]

describe('世界类项目', () => {
  it('模板新建的地图带世界：包在容器里，列表带 type Addon，详情里有世界信息', async () => {
    const { service } = await setup()
    const card = await createMap(service)
    expect(await exists(join(card.path, 'behavior_packs', 'demo_bp', 'manifest.json'))).toBe(true)
    expect(await exists(join(card.path, 'db', '.gitkeep'))).toBe(true)
    expect(await listOf(card.path, 'behavior')).toEqual([
      expect.objectContaining({ type: 'Addon' })
    ])
    const detail = await service.get(card.id)
    expect(detail).toMatchObject({
      kind: 'ok',
      value: {
        world: {
          path: '.',
          levelName: '空白地图',
          neverEntered: true,
          level: { gameType: 1, generator: 2, seed: '42', cheats: true }
        }
      }
    })
  })

  it('改世界：名称同时写 levelname.txt 与 level.dat；进入过的世界不能改种子', async () => {
    const { service } = await setup()
    const card = await createMap(service)
    const next = await service.updateWorld(card.id, {
      name: '新世界',
      gameType: 0,
      rules: { keepinventory: true }
    })
    expect(next).toMatchObject({ kind: 'ok', value: { world: { levelName: '新世界' } } })
    const level = parseLevelDat(await readFile(join(card.path, 'level.dat')))
    expect(level).toMatchObject({ name: '新世界', gameType: 0, rules: { keepinventory: true } })
    expect(await service.updateWorld(card.id, { seed: '7' })).toMatchObject({ kind: 'ok' })
    await writeFile(join(card.path, 'db', 'CURRENT'), 'MANIFEST-000001')
    expect(await service.updateWorld(card.id, { seed: '8' })).toMatchObject({
      code: 'world_entered'
    })
  })

  it('添加与移除包：放进容器并同步两个列表', async () => {
    const { service } = await setup()
    const card = await createMap(service, 'lobby')
    const added = await service.addPack(card.id, {
      kind: 'behavior',
      name: '第二个',
      folder: 'second'
    })
    expect(isOk(added) && added.value.packs.map((p) => p.path)).toContain('behavior_packs/second')
    expect(await listOf(card.path, 'behavior')).toHaveLength(2)
    const removed = await service.removePack(card.id, 'behavior_packs/second')
    expect(isOk(removed) && removed.value.packs).toHaveLength(2)
    expect(await listOf(card.path, 'behavior')).toHaveLength(1)
    expect(
      await service.addPack(card.id, { kind: 'behavior', name: 'x', folder: 'demo_bp' })
    ).toMatchObject({ code: 'pack_exists' })
  })

  it('没有世界的项目可以创建世界，已有世界时拒绝', async () => {
    const { service } = await setup()
    const card = await createMap(service)
    for (const name of ['level.dat', 'level.dat_old', 'levelname.txt']) {
      await rm(join(card.path, name))
    }
    await rm(join(card.path, 'db'), { recursive: true })
    const created = await service.createWorld(card.id, { ...SETTINGS, seed: null })
    expect(created).toMatchObject({ kind: 'ok', value: { world: { path: '.' } } })
    expect(await service.createWorld(card.id, SETTINGS)).toMatchObject({ code: 'world_exists' })
  })
})

describe('worldUpdateSchema', () => {
  it('游戏规则可以只给改过的几项', () => {
    const id = '01JD7Q2V9K6Q3W8Y5N4M2R1T0S'
    expect(worldUpdateSchema.safeParse({ id, rules: { keepinventory: true } }).success).toBe(true)
    expect(worldUpdateSchema.safeParse({ id, rules: { unknown: true } }).success).toBe(false)
  })
})
