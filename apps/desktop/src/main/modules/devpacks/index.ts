/** devpacks 模块：检测与管理本机的开发包（开发版游戏客户端），只读使用；设计见 docs/architecture/devpacks.md。 */
import { devPacksRoutes } from './devpacks.ipc'
import { createDevPacksService, type DevPacksDeps } from './devpacks.service'

export type { DevPacksDeps } from './devpacks.service'

export function createDevPacksModule(deps: DevPacksDeps) {
  const service = createDevPacksService(deps)
  return { service, routes: devPacksRoutes(service) }
}
