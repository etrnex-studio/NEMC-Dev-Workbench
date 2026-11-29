/** 测试数据的位置与占用：项目可单独指定位置并迁移，按项目或整体统计、清理；有实例在运行时不迁移、不清理。 */
import { mkdir, readdir } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { ProjectCleanTarget, ProjectStorageView } from '../../../../shared/dto/storage'
import { moveTree, removeTree, treeSize } from '../../../infra/fs-tree'
import { removeSave, removeSaveFiles } from '../saves'
import { openSaves, type TestingCtx } from '../testing.ctx'
import { SAVE_ID } from '../testing.ids'
import { saveParts } from '../testing.paths'

export interface ProjectStorageService {
  view(projectId: string): Promise<Result<ProjectStorageView>>
  choose(projectId: string): Promise<Result<ProjectStorageView>>
  reset(projectId: string): Promise<Result<ProjectStorageView>>
  clean(projectId: string, target: ProjectCleanTarget): Promise<Result<ProjectStorageView>>
  open(projectId: string): Promise<Result<null>>
}

/** 交给存储总览的测试数据：全部项目的存档与日志占用、清理全部日志，以及是否有测试在运行。 */
export interface TestData {
  usage(): Promise<{ saves: number; logs: number }>
  cleanLogs(): Promise<void>
  busy(): boolean
}

const dirsIn = async (dir: string): Promise<string[]> =>
  (await readdir(dir, { withFileTypes: true }).catch(() => []))
    .filter((d) => d.isDirectory())
    .map((d) => join(dir, d.name))

const sumOf = async (paths: readonly string[]): Promise<number> =>
  (await Promise.all(paths.map(treeSize))).reduce((a, b) => a + b, 0)

const PROJECT_RUNNING = () =>
  fail('invalid', '这个项目有测试正在运行，请先结束', { code: 'project_running' })

/** 存档目录的占用：Lane（存档）与运行日志分开统计。 */
async function usageOf(saveDirs: readonly string[]): Promise<{ saves: number; logs: number }> {
  const parts = saveDirs.map(saveParts)
  const [saves, logs] = await Promise.all([
    sumOf(parts.map((p) => p.lane)),
    sumOf(parts.map((p) => p.logs))
  ])
  return { saves, logs }
}

async function view(ctx: TestingCtx, projectId: string): Promise<Result<ProjectStorageView>> {
  const opened = await openSaves(ctx)
  if (!isOk(opened)) return opened
  const { paths } = opened.value
  return ok({
    projectId,
    dir: paths.projectDir(projectId),
    custom: paths.isCustom(projectId),
    usage: await usageOf(await dirsIn(paths.projectDir(projectId))),
    busy: ctx.registry.hasLive(projectId)
  })
}

/** 把项目目录迁到 target，然后记下（target 为 null 时迁回默认位置）。 */
async function relocate(
  ctx: TestingCtx,
  projectId: string,
  target: string | null
): Promise<Result<ProjectStorageView>> {
  if (ctx.registry.hasLive(projectId)) return PROJECT_RUNNING()
  const opened = await openSaves(ctx)
  if (!isOk(opened)) return opened
  const { paths } = opened.value
  const from = paths.projectDir(projectId)
  const to = target ?? join(paths.testingRoot, projectId)
  try {
    const present = (await readdir(from).catch(() => null)) !== null
    if (present && resolve(from) !== resolve(to)) await moveTree(from, to)
  } catch (error) {
    const reason = (error as Error).message
    return fail('invalid', `迁移失败：${reason}`, { code: 'migrate_failed', params: { reason } })
  }
  await ctx.deps.storage.setOverride(projectId, target)
  return view(ctx, projectId)
}

async function clean(
  ctx: TestingCtx,
  projectId: string,
  target: ProjectCleanTarget
): Promise<Result<ProjectStorageView>> {
  if (ctx.registry.hasLive(projectId)) return PROJECT_RUNNING()
  const opened = await openSaves(ctx)
  if (!isOk(opened)) return opened
  const { store, paths } = opened.value
  const saveDirs = await dirsIn(paths.projectDir(projectId))
  if (target === 'logs') {
    for (const dir of saveDirs) await removeTree(saveParts(dir).logs)
    ctx.deps.publish('testing:changed', { projectId })
    return view(ctx, projectId)
  }
  const saves = (await store.read()).saves.filter((s) => s.projectId === projectId)
  for (const save of saves) await removeSave(ctx, save.id)
  // 没有记录的存档目录（例如启动中途出错留下的）一并删除
  for (const dir of saveDirs.filter((d) => SAVE_ID.test(basename(d)))) {
    await removeSaveFiles(ctx, { id: basename(dir), projectId, isolation: 'worlds' }, paths)
  }
  ctx.deps.publish('testing:changed', { projectId })
  return view(ctx, projectId)
}

export function createProjectStorage(ctx: TestingCtx): ProjectStorageService {
  return {
    view: (projectId) => view(ctx, projectId),
    async choose(projectId) {
      const chosen = await ctx.deps.chooseDir()
      if (!isOk(chosen)) return chosen
      return relocate(ctx, projectId, join(chosen.value, projectId))
    },
    reset: (projectId) => relocate(ctx, projectId, null),
    clean: (projectId, target) => clean(ctx, projectId, target),
    async open(projectId) {
      const opened = await openSaves(ctx)
      if (!isOk(opened)) return opened
      const dir = opened.value.paths.projectDir(projectId)
      await mkdir(dir, { recursive: true })
      await ctx.deps.openPath(dir)
      return ok(null)
    }
  }
}

/** 全部项目的存档目录：默认位置下的各项目，加上单独指定了位置的项目。 */
async function allSaveDirs(ctx: TestingCtx): Promise<string[]> {
  const opened = await openSaves(ctx)
  if (!isOk(opened)) return []
  const overrides = Object.values(await ctx.deps.storage.overrides())
  const projects = [...(await dirsIn(opened.value.paths.testingRoot)), ...overrides]
  return (await Promise.all(projects.map(dirsIn))).flat()
}

export function createTestData(ctx: TestingCtx): TestData {
  return {
    usage: async () => usageOf(await allSaveDirs(ctx)),
    async cleanLogs() {
      for (const dir of await allSaveDirs(ctx)) await removeTree(saveParts(dir).logs)
    },
    busy: () => ctx.registry.hasLive()
  }
}
