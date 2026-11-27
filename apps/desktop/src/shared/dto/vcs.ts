/** Git 与 GitHub 的视图模型（设置页）；令牌只在主进程，这里没有。 */

export type GitSource = 'custom' | 'path' | 'common'

/** Git 检测结果：found 为可用；outdated 为版本过低；invalid 为手动指定的路径不能运行；missing 为没有找到。 */
type GitState = 'found' | 'outdated' | 'invalid' | 'missing'

export interface GitStatus {
  readonly state: GitState
  /** 正在使用（或手动指定但不可用）的可执行文件路径。 */
  readonly path: string | null
  readonly source: GitSource | null
  /** 例如 2.47.1。 */
  readonly version: string | null
  readonly minimumVersion: string
  /** 低于它时提示升级（有已公开的安全漏洞）。 */
  readonly recommendedVersion: string
  /** 全局配置的提交身份；没有设置时为空字符串。 */
  readonly identity: { readonly name: string; readonly email: string }
  /** 手动指定的路径（设置中保存的值）。 */
  readonly customPath: string | null
}

interface GithubAccount {
  readonly login: string
  readonly name: string
  readonly avatarUrl: string
  readonly profileUrl: string
  /** 实际授予的权限范围。 */
  readonly scopes: readonly string[]
}

export interface GithubStatus {
  /** 此构建是否配置了 GitHub OAuth 应用（client ID）。 */
  readonly configured: boolean
  readonly account: GithubAccount | null
  /** 令牌能否加密保存；不能时只在本次运行有效。 */
  readonly persistent: boolean
  /** 有保存的令牌但验证失败（已吊销或过期），本地令牌已删除。 */
  readonly expired: boolean
  /** 有保存的令牌，但暂时连不上 GitHub。 */
  readonly unreachable: boolean
}

/** 当前 GitHub 账号可以访问的仓库（克隆时选择）。 */
export interface GithubRepoView {
  readonly fullName: string
  readonly private: boolean
  readonly description: string
  readonly cloneUrl: string
  readonly htmlUrl: string
  readonly updatedAt: number | null
}

/** 设备码流程的第一步：界面显示用户码，并让用户在浏览器中输入。 */
export interface GithubLoginStart {
  readonly userCode: string
  readonly verificationUri: string
  readonly expiresAt: number
}
