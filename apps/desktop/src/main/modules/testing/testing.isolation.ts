/** 隔离方式决定会话名、世界目录与 Lane（docs/architecture/dev-testing.md §3）。 */
import { join } from 'node:path'
import type { TestingPaths } from './testing.paths'
import type { TestSave } from './testing.schema'

type SaveRef = Pick<TestSave, 'id' | 'projectId' | 'isolation'>

/** 每个隔离的存档有自己的 Lane，世界目录名可以固定。 */
const LANE_WORLD = 'nw_world'
/** 不隔离时 MCDK 使用 default 会话（每个项目目录一个）。 */
export const SHARED_SESSION = 'default'

export const sessionOf = (s: Pick<SaveRef, 'id' | 'isolation'>): string =>
  s.isolation === 'none' ? SHARED_SESSION : `nw-${s.id}`

/** 不隔离时世界放在真实的存档目录里，目录名按存档区分。 */
export const worldFolderOf = (s: Pick<SaveRef, 'id' | 'isolation'>): string =>
  s.isolation === 'none' ? `nw_${s.id}` : LANE_WORLD

/** 世界目录；不隔离而又找不到真实的游戏数据目录时为 null。 */
export function worldDirOf(paths: TestingPaths, s: SaveRef): string | null {
  const data =
    s.isolation === 'none'
      ? paths.gameData
      : join(paths.lane(s.projectId, s.id), 'MinecraftPE_Netease')
  return data ? join(data, 'minecraftWorlds', worldFolderOf(s)) : null
}

/** 传给 mcdk run 的 Lane；不隔离时为 null。 */
export function laneOf(paths: TestingPaths, s: SaveRef) {
  if (s.isolation === 'none') return null
  return { session: sessionOf(s), level: s.isolation, root: paths.lane(s.projectId, s.id) }
}
