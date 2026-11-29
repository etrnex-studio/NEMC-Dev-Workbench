/** 测试存档的纯规则：默认的世界设置、按原设置再次启动的参数、名称是否重复与不重复的名称；界面、主进程与 MCP 工具共用。 */
import type { TestLaunchInput, TestSaveView, TestWorldOptions } from './dto/testing'

export const defaultWorldOptions = (): TestWorldOptions => ({
  gameMode: 'creative',
  worldType: 'infinite',
  seed: null,
  cheats: true,
  keepInventory: true,
  daylightCycle: true,
  weatherCycle: true
})

/** 按存档原来的设置再次启动。 */
export const relaunchInput = (s: TestSaveView): TestLaunchInput => ({
  projectId: s.projectId,
  saveId: s.id,
  name: s.name,
  isolation: s.isolation,
  options: s.options,
  resetWorld: s.resetWorld,
  extraProjectIds: [...s.extraProjectIds],
  devpackPath: s.devpackPath ?? null
})

/** 名称比较忽略首尾空白与大小写。 */
export const sameSaveName = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase()

export const nameTaken = (
  saves: readonly { readonly id?: string; readonly name: string }[],
  name: string,
  excludeId?: string | null
): boolean =>
  saves.some((s) => (excludeId ? s.id !== excludeId : true) && sameSaveName(s.name, name))

/** 不与已有存档重名的名称：重名时依次加上 2、3……；总长不超过 64。 */
export function uniqueName(saves: readonly { readonly name: string }[], base: string): string {
  const stem = base.slice(0, 60)
  if (!nameTaken(saves, stem)) return stem
  let n = 2
  while (nameTaken(saves, `${stem} ${n}`)) n += 1
  return `${stem} ${n}`
}
