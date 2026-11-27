import { describe, expect, it } from 'vitest'
import type { WorldInfoView, WorldLevelView } from '../../../../../../../shared/dto/projects'
import { editFormOf, worldChange, worldFormValid } from './world-form'

const level: WorldLevelView = {
  name: '星露',
  gameType: 1,
  difficulty: 2,
  generator: 1,
  seed: '123',
  lastOpenedWith: '1.21.130',
  minimumClient: '1.21.0',
  lastPlayed: null,
  cheats: true,
  rules: { keepinventory: false, domobspawning: true },
  experiments: { gametest: false }
}

const worldOf = (patch: Partial<WorldInfoView> = {}): WorldInfoView => ({
  path: '.',
  levelName: '星露农场',
  level,
  neverEntered: false,
  hasIcon: false,
  packs: [],
  ...patch
})

describe('世界表单', () => {
  it('名称取 levelname.txt，开关只含 level.dat 里已有的键', () => {
    const form = editFormOf(worldOf())
    expect(form.name).toBe('星露农场')
    expect(form.settings).toMatchObject({ gameType: 1, seed: '123', cheats: true })
    expect(form.rules).toEqual({ keepinventory: false, domobspawning: true })
  })

  it('没有改动时为 null，只带改过的字段与开关', () => {
    const world = worldOf()
    const form = editFormOf(world)
    expect(worldChange(world, form)).toBeNull()
    form.name = ' 新名字 '
    form.settings.difficulty = 3
    form.rules.keepinventory = true
    form.experiments.gametest = true
    expect(worldChange(world, form)).toEqual({
      name: '新名字',
      difficulty: 3,
      rules: { keepinventory: true },
      experiments: { gametest: true }
    })
  })

  it('种子与世界类型只在世界没进入过时提交', () => {
    const entered = worldOf()
    const form = editFormOf(entered)
    form.settings = { ...form.settings, seed: '9', generator: 2 }
    expect(worldChange(entered, form)).toBeNull()
    const fresh = worldOf({ neverEntered: true })
    expect(worldChange(fresh, form)).toEqual({ seed: '9', generator: 2 })
  })

  it('level.dat 读不出来时没有可提交的改动', () => {
    const world = worldOf({ level: null })
    expect(worldChange(world, { ...editFormOf(world), name: '改名' })).toBeNull()
  })

  it('校验：名称必填，改过的种子必须是整数', () => {
    const world = worldOf({ neverEntered: true })
    const form = editFormOf(world)
    expect(worldFormValid(world, form)).toBe(true)
    expect(worldFormValid(world, { ...form, name: '  ' })).toBe(false)
    const seeded = (seed: string) => ({ ...form, settings: { ...form.settings, seed } })
    expect(worldFormValid(world, seeded(''))).toBe(false)
    expect(worldFormValid(world, seeded('-5'))).toBe(true)
    expect(worldFormValid(world, seeded('1e3'))).toBe(false)
  })
})
