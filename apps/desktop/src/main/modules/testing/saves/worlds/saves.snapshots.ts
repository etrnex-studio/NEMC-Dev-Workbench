/**
 * 存档快照与复制：快照是世界目录的副本（存档目录下的 snapshots/<时间>），恢复时整体替换世界；
 * 复制存档得到一条新记录（隔离方式不变）并带上世界的副本。复制都不跟随联接，包的链接由 MCDK 下次启动时重建。
 */
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fail, ok, type Result } from '@workbench/shared'
import type { TestSnapshotView } from '../../../../../shared/dto/testing'
import type { JsonStore } from '../../../../infra/json-store'
import { pathExists } from '../../../../infra/fs-probe'
import { copyTree, removeTree } from '../../../../infra/fs-tree'
import { newSaveId, STAMP, stampOf, startedAtOf } from '../../testing.ids'
import { worldDirOf } from '../../testing.isolation'
import type { TestingPaths } from '../../testing.paths'
import { nameTaken, putSave } from '../../testing.records'
import type { SavesFile, TestSave } from '../../testing.schema'

/** 每个存档保留的快照数，超出时删最早的。 */
const KEEP = 10
/** 存档名的长度上限（与记录的校验一致）。 */
const NAME_MAX = 64

const WORLD_MISSING = () => fail('invalid', '游戏还没有创建这个测试世界', { code: 'world_missing' })

export async function listSnapshots(
  paths: TestingPaths,
  save: TestSave
): Promise<TestSnapshotView[]> {
  const dir = paths.snapshots(save.projectId, save.id)
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  return entries
    .filter((e) => e.isDirectory() && STAMP.test(e.name))
    .map((e) => ({ id: e.name, createdAt: startedAtOf(e.name) }))
    .sort((a, b) => b.createdAt - a.createdAt)
}

export async function createSnapshot(paths: TestingPaths, save: TestSave): Promise<Result<null>> {
  const world = worldDirOf(paths, save)
  if (!world || !(await pathExists(world))) return WORLD_MISSING()
  const dir = paths.snapshots(save.projectId, save.id)
  let ts = Date.now()
  let target = join(dir, stampOf(ts))
  while (await pathExists(target)) {
    ts += 1000
    target = join(dir, stampOf(ts))
  }
  await copyTree(world, target)
  for (const old of (await listSnapshots(paths, save)).slice(KEEP)) {
    await removeTree(join(dir, old.id))
  }
  return ok(null)
}

export async function restoreSnapshot(
  paths: TestingPaths,
  save: TestSave,
  snapshotId: string
): Promise<Result<null>> {
  const world = worldDirOf(paths, save)
  const from = join(paths.snapshots(save.projectId, save.id), snapshotId)
  if (!STAMP.test(snapshotId) || !(await pathExists(from))) {
    return fail('invalid', '这个快照不存在', { code: 'snapshot_missing' })
  }
  if (!world) return WORLD_MISSING()
  await removeTree(world)
  await copyTree(from, world)
  return ok(null)
}

/** 副本的名称：原名加后缀（界面按语言给出，如“副本”），重名时依次加上序号。 */
export function copyName(
  saves: readonly TestSave[],
  input: { save: TestSave; suffix: string }
): string {
  const base = `${input.save.name} ${input.suffix}`.slice(0, NAME_MAX - 6)
  const taken = (name: string) =>
    nameTaken(saves, { projectId: input.save.projectId, name, saveId: null })
  let name = base
  for (let n = 2; taken(name); n += 1) name = `${base} ${n}`
  return name
}

export async function copySave(
  paths: TestingPaths,
  store: JsonStore<SavesFile>,
  input: { save: TestSave; suffix: string }
): Promise<Result<TestSave>> {
  const copy: TestSave = {
    ...input.save,
    id: newSaveId(),
    name: copyName((await store.read()).saves, input),
    createdAt: Date.now(),
    lastLaunchedAt: null,
    lastError: null
  }
  const world = worldDirOf(paths, input.save)
  const target = worldDirOf(paths, copy)
  if (world && target && (await pathExists(world))) await copyTree(world, target)
  await putSave(store, copy)
  return ok(copy)
}
