/** 测试数据的位置：<根>/testing/<项目>/<存档>/{lane,logs,snapshots}；单独指定了位置的项目用自己的目录。 */
import { join } from 'node:path'
import { isOk, ok, type Result } from '@workbench/shared'
import type { TestingDeps } from './testing.ports'

/** 存储根目录下的测试数据目录（迁移存储位置时整体搬走）。 */
export const TESTING_DIR = 'testing'
const SAVES_FILE = 'saves.json'
/** 存档目录下：MCDK 的 Lane、运行日志、世界快照。 */
const SAVE_PARTS = { lane: 'lane', logs: 'logs', snapshots: 'snapshots' } as const

export interface TestingPaths {
  readonly testingRoot: string
  readonly savesFile: string
  /** 真实的游戏数据目录（%APPDATA%\MinecraftPE_Netease）；找不到时为 null。 */
  readonly gameData: string | null
  projectDir(projectId: string): string
  isCustom(projectId: string): boolean
  saveDir(projectId: string, saveId: string): string
  lane(projectId: string, saveId: string): string
  logs(projectId: string, saveId: string): string
  snapshots(projectId: string, saveId: string): string
}

/** 不读存档记录的路径规则（按项目目录统计占用、清理日志时用）。 */
export const saveParts = (saveDir: string) => ({
  lane: join(saveDir, SAVE_PARTS.lane),
  logs: join(saveDir, SAVE_PARTS.logs)
})

export async function pathsOf(deps: TestingDeps): Promise<Result<TestingPaths>> {
  const root = await deps.storage.root()
  if (!isOk(root)) return root
  const overrides = await deps.storage.overrides()
  const testingRoot = join(root.value, TESTING_DIR)
  const projectDir = (id: string): string => overrides[id] ?? join(testingRoot, id)
  const saveDir = (id: string, save: string): string => join(projectDir(id), save)
  return ok({
    testingRoot,
    savesFile: join(testingRoot, SAVES_FILE),
    gameData: deps.gameData,
    projectDir,
    isCustom: (id) => id in overrides,
    saveDir,
    lane: (id, save) => join(saveDir(id, save), SAVE_PARTS.lane),
    logs: (id, save) => join(saveDir(id, save), SAVE_PARTS.logs),
    snapshots: (id, save) => join(saveDir(id, save), SAVE_PARTS.snapshots)
  })
}

/** MCDK 的项目目录放在项目的 .mcwb 里（会话记录与会话日志），整个目录不进版本库。 */
export const mcdkProjectOf = (projectDir: string): string => join(projectDir, '.mcwb', 'mcdk')
