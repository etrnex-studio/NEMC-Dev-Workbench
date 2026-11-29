/** 删除存档：隔离的存档先由 MCDK 摘掉 Lane 的入口与联接，不隔离的删除它在真实存档目录里的世界，都不跟随联接。 */
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import { removeTree } from '../../../infra/fs-tree'
import { withSave, type TestingCtx } from '../testing.ctx'
import { laneOf, sessionOf, worldDirOf } from '../testing.isolation'
import { mcdkProjectOf, type TestingPaths } from '../testing.paths'
import { updateSaves } from '../testing.records'
import type { TestSave } from '../testing.schema'

/** 存档的文件：Lane、世界、存档目录与 MCDK 配置。 */
export async function removeSaveFiles(
  ctx: Pick<TestingCtx, 'deps'>,
  save: Pick<TestSave, 'id' | 'projectId' | 'isolation'>,
  paths: TestingPaths
): Promise<void> {
  const [cli, project] = await Promise.all([
    ctx.deps.mcdk.cli(),
    ctx.deps.projects.packsOf(save.projectId)
  ])
  const mcdkProject = isOk(project) ? mcdkProjectOf(project.value.dir) : null
  const lane = laneOf(paths, save)
  if (lane && isOk(cli) && mcdkProject) {
    await cli.value.laneRemove({ project: mcdkProject, session: sessionOf(save) }, lane.root)
  }
  const world = save.isolation === 'none' ? worldDirOf(paths, save) : null
  if (world) await removeTree(world)
  await removeTree(paths.saveDir(save.projectId, save.id))
  if (mcdkProject) await rm(join(mcdkProject, 'configs', `${save.id}.json`), { force: true })
}

/** 删除存档的文件与记录；游戏还在运行时不删。 */
export function removeSave(ctx: TestingCtx, saveId: string): Promise<Result<null>> {
  return withSave(ctx, saveId, async (save, { store, paths }) => {
    if (ctx.registry.liveOf(saveId)) {
      return fail('invalid', '这个测试存档的游戏还在运行，请先结束', { code: 'save_running' })
    }
    await removeSaveFiles(ctx, save, paths)
    await updateSaves(store, (saves) => saves.filter((s) => s.id !== saveId))
    ctx.deps.publish('testing:changed', { projectId: save.projectId })
    return ok(null)
  })
}
