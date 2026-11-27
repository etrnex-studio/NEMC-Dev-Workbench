/** github 模块：OAuth 设备码授权、账号与仓库（列出、创建）（ADR-0016）；令牌只在主进程。 */
import { githubRoutes } from './github.ipc'
import { createGithubService, type GithubDeps } from './github.service'

export { GITHUB_PREFIXES } from './github.scopes'
export type { GithubDeps } from './github.service'

export function createGithubModule(deps: GithubDeps) {
  const service = createGithubService(deps)
  return { service, routes: githubRoutes(service) }
}
