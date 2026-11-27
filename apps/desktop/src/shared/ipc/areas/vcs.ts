/** Git 与 GitHub 的 IPC 契约：检测系统 Git、GitHub 设备码授权。 */
import type { GithubLoginStart, GithubRepoView, GithubStatus, GitStatus } from '../../dto/vcs'

export interface VcsContract {
  'git:detect': { request: null; response: GitStatus }
  /** 清除手动指定的路径，恢复自动查找。 */
  'git:reset-path': { request: null; response: GitStatus }
  /** 经系统对话框选择 git 可执行文件并保存（界面不能直接传入路径）。 */
  'git:choose-path': { request: null; response: GitStatus }
  'github:status': { request: null; response: GithubStatus }
  /** 申请设备码并在浏览器打开验证页。 */
  'github:login-start': { request: null; response: GithubLoginStart }
  /** 等待用户在浏览器中完成授权；取消、过期或拒绝时返回失败。 */
  'github:login-wait': { request: null; response: GithubStatus }
  'github:login-cancel': { request: null; response: null }
  'github:logout': { request: null; response: GithubStatus }
  /** 可以访问的仓库（自己的、协作的、所属组织的），按更新时间排序，最多 300 个。 */
  'github:repos': { request: null; response: GithubRepoView[] }
}

export const VCS_CHANNELS = [
  'git:detect',
  'git:reset-path',
  'git:choose-path',
  'github:status',
  'github:login-start',
  'github:login-wait',
  'github:login-cancel',
  'github:logout',
  'github:repos'
] as const satisfies readonly (keyof VcsContract)[]
