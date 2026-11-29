/** 仅创建或编辑测试存档（不启动游戏）：校验重名、运行态与地图限制，并在世界已创建时同步 level.dat。 */
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import { editLevelDat } from '@workbench/workspace-core'
import type {
  TestGameMode,
  TestLaunchInput,
  TestWorldOptions
} from '../../../../shared/dto/testing'
import { sameSaveName } from '../../../../shared/test-save'
import { pathExists } from '../../../infra/fs-probe'
import { newSaveId } from '../testing.ids'
import { worldDirOf } from '../testing.isolation'
import { nameTaken, putSave } from '../testing.records'
import type { TestSave } from '../testing.schema'
import type { LaunchCtx } from './saves.launch'

const GAME_TYPE: Readonly<Record<TestGameMode, number>> = {
  survival: 0,
  creative: 1,
  adventure: 2
}

const duplicateError = (name: string) =>
  fail('invalid', `这个项目已有名为“${name.trim()}”的测试存档`, {
    code: 'duplicate_name',
    params: { name: name.trim() }
  })

/** 世界已存在时同步修改 level.dat 与 levelname.txt，使名称、游戏模式与规则生效。 */
async function syncWorldFiles(worldDir: string, name: string, options: TestWorldOptions) {
  const levelFile = join(worldDir, 'level.dat')
  if (await pathExists(levelFile)) {
    const raw = await readFile(levelFile).catch(() => null)
    const edited = raw
      ? editLevelDat(new Uint8Array(raw), {
          name,
          gameType: GAME_TYPE[options.gameMode],
          cheats: options.cheats,
          rules: {
            keepinventory: options.keepInventory,
            dodaylightcycle: options.daylightCycle,
            doweathercycle: options.weatherCycle
          }
        })
      : null
    if (edited) await writeFile(levelFile, edited)
  }
  const nameFile = join(worldDir, 'levelname.txt')
  if (await pathExists(nameFile)) await writeFile(nameFile, name, 'utf8')
}

async function createSave(ctx: LaunchCtx, input: TestLaunchInput): Promise<Result<TestSave>> {
  const file = await ctx.store.read()
  if (nameTaken(file.saves, input)) return duplicateError(input.name)
  const project = await ctx.deps.projects.packsOf(input.projectId)
  if (!isOk(project)) return project
  const created: TestSave = {
    id: newSaveId(),
    projectId: input.projectId,
    name: input.name,
    isolation: input.isolation,
    options: input.options,
    resetWorld: input.resetWorld,
    devpackVersion: null,
    devpackPath: input.devpackPath,
    extraProjectIds: [...input.extraProjectIds],
    createdAt: Date.now(),
    lastLaunchedAt: null,
    lastError: null
  }
  await putSave(ctx.store, created)
  ctx.deps.publish('testing:changed', { projectId: created.projectId })
  return ok(created)
}

async function editSave(ctx: LaunchCtx, input: TestLaunchInput): Promise<Result<TestSave>> {
  const file = await ctx.store.read()
  const found = file.saves.find((s) => s.id === input.saveId && s.projectId === input.projectId)
  if (!found) return fail('invalid', '找不到这个测试存档', { code: 'unknown_save' })
  if (ctx.registry.liveOf(found.id)) {
    return fail('invalid', '游戏正在运行，请先停止', { code: 'save_running' })
  }
  const project = await ctx.deps.projects.packsOf(found.projectId)
  if (!isOk(project)) return project
  if (await pathExists(join(project.value.dir, 'level.dat'))) {
    return fail('invalid', '地图项目的测试存档不支持编辑', { code: 'map_save_readonly' })
  }
  if (!sameSaveName(found.name, input.name) && nameTaken(file.saves, input)) {
    return duplicateError(input.name)
  }
  const world = worldDirOf(ctx.paths, found)
  const worldExists = world !== null && (await pathExists(world))
  const options: TestWorldOptions = worldExists
    ? { ...input.options, worldType: found.options.worldType, seed: found.options.seed }
    : input.options
  const devpackChanged = input.devpackPath !== found.devpackPath
  const updated: TestSave = {
    ...found,
    name: input.name,
    options,
    resetWorld: found.resetWorld,
    extraProjectIds: [...input.extraProjectIds],
    devpackPath: input.devpackPath,
    devpackVersion: devpackChanged ? null : found.devpackVersion
  }
  if (worldExists && world) await syncWorldFiles(world, updated.name, updated.options)
  await putSave(ctx.store, updated)
  ctx.deps.publish('testing:changed', { projectId: updated.projectId })
  return ok(updated)
}

export function saveTest(ctx: LaunchCtx, input: TestLaunchInput): Promise<Result<TestSave>> {
  return input.saveId === null ? createSave(ctx, input) : editSave(ctx, input)
}
