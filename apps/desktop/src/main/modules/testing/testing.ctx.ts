/** 各子领域共用的上下文：外部能力、实例登记表，以及打开存档记录与按 ID 找存档。 */
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { JsonStore } from '../../infra/json-store'
import type { Registry } from './logs/logs.registry'
import { pathsOf, type TestingPaths } from './testing.paths'
import type { TestingDeps } from './testing.ports'
import type { SavesFile, TestSave } from './testing.schema'

export interface TestingCtx {
  readonly deps: TestingDeps
  readonly registry: Registry
}

export interface Opened {
  readonly store: JsonStore<SavesFile>
  readonly paths: TestingPaths
}

export async function openSaves(ctx: Pick<TestingCtx, 'deps'>): Promise<Result<Opened>> {
  const paths = await pathsOf(ctx.deps)
  if (!isOk(paths)) return paths
  return ok({ store: ctx.deps.openStore(paths.value.savesFile), paths: paths.value })
}

/** 找到存档后执行操作；存档不存在时失败。 */
export async function withSave<T>(
  ctx: Pick<TestingCtx, 'deps'>,
  saveId: string,
  run: (save: TestSave, opened: Opened) => Promise<Result<T>>
): Promise<Result<T>> {
  const opened = await openSaves(ctx)
  if (!isOk(opened)) return opened
  const save = (await opened.value.store.read()).saves.find((s) => s.id === saveId)
  if (!save) return fail('invalid', '找不到这个测试存档', { code: 'unknown_save' })
  return run(save, opened.value)
}
