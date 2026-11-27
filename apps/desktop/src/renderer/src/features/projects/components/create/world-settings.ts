/** 世界设置表单（新建项目、创建世界与信息页共用）：可选的取值、种子校验与提交内容（纯函数）。 */
import type { WorldSettingsInput } from '../../../../../../shared/dto/projects'

/** 种子：十进制整数，可带负号（与主进程的校验一致）。 */
const SEED = /^-?\d{1,20}$/
export const SEED_MAX = 21

export interface WorldSettingsForm {
  gameType: number
  difficulty: number
  generator: number
  /** 新建时留空为随机。 */
  seed: string
  cheats: boolean
}

export type WorldChoice = 'gameType' | 'difficulty' | 'generator'

/** 可以选择的取值；当前值不在其中时（旁观、旧版世界）作为锁定的一项显示。 */
export const WORLD_CHOICES: Readonly<Record<WorldChoice, readonly number[]>> = {
  gameType: [0, 1, 2],
  difficulty: [0, 1, 2, 3],
  generator: [1, 2]
}

const CHOICE_GROUPS: Readonly<Record<WorldChoice, string>> = {
  gameType: 'gameTypes',
  difficulty: 'difficulties',
  generator: 'generators'
}

/** 某个取值的文本键；没有文本的编号由调用方原样显示。 */
export const choiceKey = (choice: WorldChoice, value: number): string =>
  `projects.info.world.${CHOICE_GROUPS[choice]}.${value}`

/** 与模板默认的世界一致：创造、普通、无限、允许作弊。 */
export const blankWorldSettings = (): WorldSettingsForm => ({
  gameType: 1,
  difficulty: 2,
  generator: 1,
  seed: '',
  cheats: true
})

/** 留空（随机）或合规的种子。 */
export const seedValid = (seed: string): boolean => seed.trim() === '' || SEED.test(seed.trim())

export const toWorldSettings = (form: WorldSettingsForm): WorldSettingsInput => ({
  gameType: form.gameType,
  difficulty: form.difficulty,
  generator: form.generator,
  seed: form.seed.trim() || null,
  cheats: form.cheats
})
