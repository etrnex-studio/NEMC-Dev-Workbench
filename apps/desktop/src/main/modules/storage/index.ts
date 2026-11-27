/** storage 模块：存储根目录（默认资源库）的位置、各类占用、迁移与清理；测试数据经 testing 模块提供的端口统计与清理。 */
import { storageRoutes } from './storage.ipc'
import { createStorageService, type StorageDeps } from './storage.service'

export type { StorageDeps } from './storage.service'
export { storageRootOf } from './storage.paths'

export function createStorageModule(deps: StorageDeps) {
  const service = createStorageService(deps)
  return { service, routes: storageRoutes(service) }
}
