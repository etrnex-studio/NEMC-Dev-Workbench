import { LOGIN_NAVIGATION_SUFFIXES } from '@workbench/nemc-api'

/** 登录窗口只允许 https 顶层导航到平台与通行证相关域名。 */
export function isLoginNavigationAllowed(url: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false
  const host = parsed.hostname.toLowerCase()
  return LOGIN_NAVIGATION_SUFFIXES.some((suffix) => host.endsWith(suffix))
}
