/** 信息页的世界表单：从世界信息生成表单，校验并比较出要提交的改动（只带改过的字段，纯函数）。 */
import type {
  WorldChange,
  WorldInfoView,
  WorldLevelView
} from '../../../../../../../shared/dto/projects'
import { seedValid, type WorldSettingsForm } from '../../create/world-settings'

/** 世界名称的上限（与 .mcwb 的项目名称一致）。 */
export const WORLD_NAME_MAX = 64

export interface WorldEditForm {
  name: string
  settings: WorldSettingsForm
  /** 常用游戏规则：只含 level.dat 里已有的键。 */
  rules: Record<string, boolean>
  /** 实验性玩法：只含 level.dat 里已有的键。 */
  experiments: Record<string, boolean>
}

type Flags = Readonly<Record<string, boolean>>

/** 读不到的字段按游戏的默认值填；没改动时不会提交。 */
function settingsOf(level: WorldLevelView | null): WorldSettingsForm {
  return {
    gameType: level?.gameType ?? 0,
    difficulty: level?.difficulty ?? 2,
    generator: level?.generator ?? 1,
    seed: level?.seed ?? '',
    cheats: level?.cheats ?? false
  }
}

export function editFormOf(world: WorldInfoView | null): WorldEditForm {
  const level = world?.level ?? null
  return {
    name: world?.levelName ?? level?.name ?? '',
    settings: settingsOf(level),
    rules: { ...level?.rules },
    experiments: { ...level?.experiments }
  }
}

/** 改过的开关；没有时为 undefined。 */
function changedFlags(before: Flags, after: Flags): Record<string, boolean> | undefined {
  const changed = Object.entries(after).filter(([key, on]) => before[key] !== on)
  return changed.length ? Object.fromEntries(changed) : undefined
}

/** 种子与世界类型只在世界还没进入过时提交。 */
function settingsChange(
  before: WorldSettingsForm,
  after: WorldSettingsForm,
  shape: boolean
): WorldChange {
  const seed = after.seed.trim()
  return {
    ...(after.gameType !== before.gameType ? { gameType: after.gameType } : {}),
    ...(after.difficulty !== before.difficulty ? { difficulty: after.difficulty } : {}),
    ...(after.cheats !== before.cheats ? { cheats: after.cheats } : {}),
    ...(shape && after.generator !== before.generator ? { generator: after.generator } : {}),
    ...(shape && seed !== before.seed ? { seed } : {})
  }
}

/** 要提交的改动；没有改动或 level.dat 读不出来时为 null。 */
export function worldChange(world: WorldInfoView, form: WorldEditForm): WorldChange | null {
  if (!world.level) return null
  const before = editFormOf(world)
  const name = form.name.trim()
  const rules = changedFlags(before.rules, form.rules)
  const experiments = changedFlags(before.experiments, form.experiments)
  const change: WorldChange = {
    ...(name !== before.name ? { name } : {}),
    ...settingsChange(before.settings, form.settings, world.neverEntered),
    ...(rules ? { rules } : {}),
    ...(experiments ? { experiments } : {})
  }
  return Object.keys(change).length ? change : null
}

/** 名称必填；种子改动时必须是整数（不能留空）。 */
export function worldFormValid(world: WorldInfoView, form: WorldEditForm): boolean {
  const name = form.name.trim()
  const seed = form.settings.seed.trim()
  const seedOk = seed === editFormOf(world).settings.seed || (seed !== '' && seedValid(seed))
  return name !== '' && name.length <= WORLD_NAME_MAX && seedOk
}
