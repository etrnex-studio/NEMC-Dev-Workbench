/** 平台会话 Cookie 的名称，脱敏与登录校验共用（docs/internal/platform/README.md §2）。 */
export const SESSION_COOKIES = [
  'NTES_SESS',
  'S_INFO',
  'P_INFO',
  'NETS_LAUNCHER',
  'oversea_authcode'
] as const

/** 缺少即不可能登录成功的 Cookie；其余名称是否必需以 /users/me 的结果为准。 */
export const REQUIRED_SESSION_COOKIES = ['NTES_SESS'] as const

export function missingSessionCookies(names: readonly string[]): string[] {
  return REQUIRED_SESSION_COOKIES.filter((required) => !names.includes(required))
}
