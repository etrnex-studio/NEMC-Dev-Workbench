/** Cookie 请求头文本的解析；兼容整行复制的 Set-Cookie，属性只用来推算有效期。 */
export interface CookiePair {
  readonly name: string
  readonly value: string
}

export interface ParsedCookieHeader {
  /** 按名称去重，同名以最后一次出现为准。 */
  readonly cookies: readonly CookiePair[]
  /** 无法识别的片段数，例如没有等号或名称含非法字符。 */
  readonly invalid: number
  /** 来自 Max-Age 属性（秒）。 */
  readonly maxAgeSeconds?: number
  /** 来自 Expires 属性（毫秒时间戳）。 */
  readonly expiresAt?: number
}

const ATTRIBUTES = new Set([
  'domain',
  'path',
  'expires',
  'max-age',
  'httponly',
  'secure',
  'samesite',
  'priority',
  'partitioned'
])
// RFC 6265 的 cookie-name 是 HTTP token
const TOKEN = /^[!#$%&'*+\-.^`|~\w]+$/
const PREFIX = /^\s*(set-)?cookie\s*:/i

interface Lifetime {
  maxAgeSeconds?: number
  expiresAt?: number
}

function readAttribute(name: string, value: string, lifetime: Lifetime): void {
  if (name === 'max-age' && /^-?\d+$/.test(value)) lifetime.maxAgeSeconds = Number(value)
  if (name === 'expires' && !Number.isNaN(Date.parse(value))) lifetime.expiresAt = Date.parse(value)
}

export function parseCookieHeader(text: string): ParsedCookieHeader {
  const cookies = new Map<string, string>()
  const lifetime: Lifetime = {}
  let invalid = 0
  const parts = text
    .split(/\r?\n/)
    .flatMap((line) => line.replace(PREFIX, '').split(';'))
    .map((part) => part.trim())
    .filter(Boolean)
  for (const part of parts) {
    const eq = part.indexOf('=')
    const name = (eq < 0 ? part : part.slice(0, eq)).trim()
    const value = eq < 0 ? '' : part.slice(eq + 1).trim()
    if (ATTRIBUTES.has(name.toLowerCase())) readAttribute(name.toLowerCase(), value, lifetime)
    else if (eq > 0 && TOKEN.test(name)) cookies.set(name, value)
    else invalid++
  }
  return {
    cookies: [...cookies].map(([name, value]) => ({ name, value })),
    invalid,
    ...lifetime
  }
}
