/**
 * GitHub 凭据：访问令牌，以及 OAuth App 开启令牌过期时的刷新令牌与两者的过期时间（docs/dev/github-oauth.md §5）。
 * 加密存放在 SecretStore；早先保存的纯字符串令牌读作不过期的凭据。
 */

export interface Credential {
  readonly token: string
  /** 应用没有开启令牌过期时为 null。 */
  readonly refreshToken: string | null
  /** 访问令牌的过期时间（毫秒时间戳）；不过期为 null。 */
  readonly expiresAt: number | null
  /** 刷新令牌的过期时间；每次刷新都会换成新的刷新令牌并重新计时。 */
  readonly refreshExpiresAt: number | null
}

/** 授权或刷新时 GitHub 返回的令牌（有效期为秒）。 */
export interface TokenGrant {
  readonly token: string
  readonly scopes: readonly string[]
  readonly refreshToken: string | null
  readonly expiresIn: number | null
  readonly refreshExpiresIn: number | null
}

/** 提前这么久换新，避免请求途中过期。 */
const REFRESH_MARGIN_MS = 5 * 60_000

export function credentialOf(grant: TokenGrant, now: number): Credential {
  return {
    token: grant.token,
    refreshToken: grant.refreshToken,
    expiresAt: grant.expiresIn === null ? null : now + grant.expiresIn * 1000,
    refreshExpiresAt: grant.refreshExpiresIn === null ? null : now + grant.refreshExpiresIn * 1000
  }
}

export const encodeCredential = (c: Credential): string => JSON.stringify(c)

const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const time = (v: unknown): number | null => (typeof v === 'number' ? v : null)

export function decodeCredential(raw: string): Credential | null {
  if (!raw.startsWith('{')) {
    return { token: raw, refreshToken: null, expiresAt: null, refreshExpiresAt: null }
  }
  try {
    const value = JSON.parse(raw) as Record<string, unknown>
    const token = text(value['token'])
    if (!token) return null
    return {
      token,
      refreshToken: text(value['refreshToken']),
      expiresAt: time(value['expiresAt']),
      refreshExpiresAt: time(value['refreshExpiresAt'])
    }
  } catch {
    return null
  }
}

/** 访问令牌已过期或快过期，且有刷新令牌可用。 */
export const needsRefresh = (c: Credential, now: number): boolean =>
  c.refreshToken !== null && c.expiresAt !== null && now >= c.expiresAt - REFRESH_MARGIN_MS

/** 刷新令牌也已过期：只能重新登录。 */
export const refreshExpired = (c: Credential, now: number): boolean =>
  c.refreshExpiresAt !== null && now >= c.refreshExpiresAt
