/** updater 模块：应用内更新的状态、检查、下载与重启安装；electron-updater 经端口注入。 */
import { updaterRoutes } from './updater.ipc'
import { createUpdaterService, type UpdaterDeps } from './updater.service'

export function createUpdaterModule(deps: UpdaterDeps) {
  const service = createUpdaterService(deps)
  return { service, routes: updaterRoutes(service) }
}
