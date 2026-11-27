/** projects 模块：资源库中的项目登记、新建、导入与外部目录登记，以及仓库与平台绑定（docs/architecture/project-management.md）。 */
import { projectsRoutes } from './projects.ipc'
import type { ProjectsDeps } from './projects.ports'
import { createProjectsService } from './projects.service'

export type { ProjectsDeps } from './projects.ports'
export type { ProjectsService } from './projects.service'
export { emptyProjectIndex, projectIndexSchema } from './projects.schema'

export function createProjectsModule(deps: ProjectsDeps) {
  const service = createProjectsService(deps)
  return { service, routes: projectsRoutes(service) }
}
