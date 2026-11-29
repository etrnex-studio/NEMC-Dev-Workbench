/** 存档在界面上的样子：世界是否已创建、世界缩略图、运行中的实例与快照。 */
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { TestSaveView } from '../../../../shared/dto/testing'
import { pathExists } from '../../../infra/fs-probe'
import type { TestingCtx } from '../testing.ctx'
import { sessionOf, worldDirOf } from '../testing.isolation'
import type { TestingPaths } from '../testing.paths'
import type { TestSave } from '../testing.schema'
import { listSnapshots } from './worlds/saves.snapshots'

const MAX_ICON_BYTES = 512 * 1024

/** 游戏为世界生成的缩略图；不存在或过大时为空字符串。 */
async function worldIcon(world: string): Promise<string> {
  const file = join(world, 'world_icon.jpeg')
  if (((await stat(file).catch(() => null))?.size ?? Infinity) > MAX_ICON_BYTES) return ''
  return `data:image/jpeg;base64,${(await readFile(file)).toString('base64')}`
}

export async function viewOf(
  ctx: TestingCtx,
  paths: TestingPaths,
  s: TestSave
): Promise<TestSaveView> {
  const world = worldDirOf(paths, s)
  return {
    id: s.id,
    projectId: s.projectId,
    name: s.name,
    isolation: s.isolation,
    mcdkSession: sessionOf(s),
    options: s.options,
    resetWorld: s.resetWorld,
    devpackVersion: s.devpackVersion,
    devpackPath: s.devpackPath,
    extraProjectIds: s.extraProjectIds,
    createdAt: s.createdAt,
    lastLaunchedAt: s.lastLaunchedAt,
    lastError: s.lastError,
    worldExists: world !== null && (await pathExists(world)),
    iconUrl: world ? await worldIcon(world).catch(() => '') : '',
    instance: ctx.registry.instanceOf(s.id),
    snapshots: await listSnapshots(paths, s)
  }
}
