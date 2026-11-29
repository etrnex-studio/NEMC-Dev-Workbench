/** testing 模块：由 MCDK 启动开发包，跟踪运行中的实例与日志，提供调试工具（docs/architecture/dev-testing.md）。 */
import { isOk } from '@workbench/shared'
import { inspectRoutes } from './inspect'
import { adoptRunning, createLogService, createRegistry, logRoutes, type LogSource } from './logs'
import { createSavesService, exitReason, savesRoutes } from './saves'
import { createProjectStorage, createTestData, projectStorageRoutes } from './storage'
import { createTestingControl } from './testing.control'
import { openSaves } from './testing.ctx'
import type { SessionPort, TestingDeps } from './testing.ports'
import { updateSaves } from './testing.records'

export type { TestingControl } from './testing.control'
export type { TestingDeps } from './testing.ports'
export type { TestData } from './storage'
export { TESTING_DIR } from './testing.paths'
export { emptySavesFile, savesFileSchema } from './testing.schema'

/** 实例结束时把启动失败的原因记到存档上（见 exitReason），其他情况清空。 */
async function recordEnd(deps: TestingDeps, source: LogSource, session: SessionPort | null) {
  const lastError = exitReason({
    code: session?.exitCode ?? null,
    stopped: session?.stopped === true,
    readyCount: source.readyCount
  })
  const opened = await openSaves({ deps })
  if (!isOk(opened)) return
  await updateSaves(opened.value.store, (saves) =>
    saves.map((s) => (s.id === source.saveId ? { ...s, lastError } : s))
  )
  // 结束时界面已刷新过一次，记下原因后再通知一次
  deps.publish('testing:changed', { projectId: source.projectId })
}

/** 应用启动后稍等再接回仍在运行的测试，不拖慢启动。 */
const ADOPT_DELAY_MS = 1500

export function createTestingModule(deps: TestingDeps) {
  const registry = createRegistry({
    cli: deps.mcdk.cli,
    publish: deps.publish,
    logger: deps.logger,
    onEnded: (source, session) => void recordEnd(deps, source, session)
  })
  const ctx = { deps, registry }
  const saves = createSavesService(ctx)
  setTimeout(() => {
    adoptRunning(ctx).catch((error: unknown) =>
      deps.logger.warn('testing', `接回运行中的测试失败：${String(error)}`)
    )
  }, ADOPT_DELAY_MS).unref?.()
  return {
    testData: createTestData(ctx),
    control: createTestingControl(ctx),
    routes: [
      ...savesRoutes(saves),
      ...logRoutes(createLogService(ctx)),
      ...inspectRoutes(ctx),
      ...projectStorageRoutes(createProjectStorage(ctx))
    ]
  }
}
