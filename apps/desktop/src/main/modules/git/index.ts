/** git 模块：查找与校验系统已安装的 Git（ADR-0015），以及状态、提交、远程、推送与克隆等仓库操作。 */
import { gitRoutes } from './git.ipc'
import { createGitService, type GitDeps } from './git.service'

export type { GitDeps } from './git.service'

export function createGitModule(deps: GitDeps) {
  const service = createGitService(deps)
  return { service, routes: gitRoutes(service) }
}
