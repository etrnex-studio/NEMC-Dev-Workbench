/** tracy 模块：Tracy Profiler 的查找、下载与启动（查看 Native 性能分析的完整时间线）。 */
import { tracyRoutes } from './tracy.ipc'
import { createTracyService, type TracyDeps } from './tracy.service'

export type { TracyDeps } from './tracy.service'

export function createTracyModule(deps: TracyDeps) {
  const service = createTracyService(deps)
  return { service, routes: tracyRoutes(service) }
}
