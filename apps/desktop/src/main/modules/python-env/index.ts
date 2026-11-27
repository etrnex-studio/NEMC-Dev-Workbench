/** python-env 模块：模拟审查的 Python 环境（用户自己的 Python 2.7 与其中的模块）的检测、设置与模块安装。 */
import { pythonEnvRoutes } from './python-env.ipc'
import { createPythonEnvService, type PythonEnvDeps } from './python-env.service'

export type { PythonEnvDeps, PythonEnvService } from './python-env.service'

export function createPythonEnvModule(deps: PythonEnvDeps) {
  const service = createPythonEnvService(deps)
  return { service, routes: pythonEnvRoutes(service) }
}
