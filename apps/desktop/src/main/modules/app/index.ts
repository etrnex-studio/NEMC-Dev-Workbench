/** app 模块：应用信息、第三方许可清单、按安全策略打开外链。 */
import { appRoutes } from './app.ipc'
import { createAppService, type AppServiceDeps } from './app.service'

export function createAppModule(deps: AppServiceDeps) {
  const service = createAppService(deps)
  return { service, routes: appRoutes(service) }
}
