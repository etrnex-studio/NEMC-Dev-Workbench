/**
 * 申请的权限范围（ADR-0016）：读写仓库、修改工作流、列出组织、读取账号与邮箱。
 * 调整后已登录的用户需要重新授权。
 */
export const GITHUB_SCOPES = ['repo', 'workflow', 'read:org', 'read:user', 'user:email'] as const

/** 允许访问的地址前缀；其他 GitHub 地址一律拒绝。 */
export const GITHUB_PREFIXES = ['https://github.com/login/', 'https://api.github.com/'] as const

/** REST 接口的公共请求头：固定 API 版本。 */
export const GITHUB_API_HEADERS = {
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28'
} as const
