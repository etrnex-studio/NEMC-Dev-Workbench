/**
 * 脱敏工具：日志、错误信息、诊断输出在落盘或展示前必须经过这里。
 * 规则见 docs/conventions/engineering.md §9 与 docs/conventions/platform-safety.md §3。
 */

import { SESSION_COOKIES } from './session-cookies'

export const REDACTED = '[已脱敏]'

const SENSITIVE_HEADERS = new Set([
  'cookie',
  'set-cookie',
  'authorization',
  'account-token',
  'x-ntes-signature'
])

/** 文本中的整行 Cookie / Set-Cookie 头：值里可能含任意名称的 Cookie，整体替换。 */
const COOKIE_HEADER = /\b(cookie|set-cookie)(\s*:\s*)[^\r\n]*/gi
const COOKIE_PAIR = new RegExp(`\\b(${SESSION_COOKIES.join('|')})=([^;\\s]+)`, 'g')
const AUTH_SCHEME = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi
const GITHUB_TOKEN = /\b(?:gh[opusr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+)\b/g
const API_KEY_TOKEN =
  /\b(?:sk-ant-[A-Za-z0-9_-]{16,}|sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16})\b/g
const SECRET_FIELD =
  /(["']?(?:token|sign|signature|authorization|password|account_token|api_key|mcwb_mcp_token|nemc_mcp_token)["']?\s*[:=]\s*["']?)((?:(?:Bearer|Basic)\s+)?[^"',;\s&}]+)/gi

const SECRET_PLACEHOLDER = '[REDACTED]'
const MIN_SECRET_LENGTH = 8

/** 替换文本中的 Cookie 头、会话 Cookie 值，以及常见的令牌、API 密钥、签名、密码字段。 */
export function redactText(text: string): string {
  return text
    .replace(COOKIE_HEADER, `$1$2${REDACTED}`)
    .replace(COOKIE_PAIR, `$1=${REDACTED}`)
    .replace(SECRET_FIELD, `$1${REDACTED}`)
    .replace(AUTH_SCHEME, `$1 ${REDACTED}`)
    .replace(GITHUB_TOKEN, REDACTED)
    .replace(API_KEY_TOKEN, REDACTED)
}

/** 先执行常规脱敏，再按精确匹配替换所有长度不少于 8 的已知密钥。 */
export function redactSecrets(text: string, secrets: readonly string[]): string {
  let out = redactText(text)
  const ordered = [...new Set(secrets.filter((s) => s.length >= MIN_SECRET_LENGTH))].sort(
    (a, b) => b.length - a.length
  )
  for (const secret of ordered) {
    out = out.replaceAll(secret, SECRET_PLACEHOLDER)
  }
  return out
}

/** 返回脱敏后的请求头副本；不修改入参。 */
export function redactHeaders(headers: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [
      key,
      SENSITIVE_HEADERS.has(key.toLowerCase()) ? REDACTED : value
    ])
  )
}

/** 保留协议、主机与路径，查询参数只保留键名。无法解析时整体脱敏。 */
export function redactUrl(url: string): string {
  try {
    const parsed = new URL(url)
    const keys = [...parsed.searchParams.keys()]
    const query = keys.length ? `?${keys.map((k) => `${k}=${REDACTED}`).join('&')}` : ''
    return `${parsed.origin}${parsed.pathname}${query}`
  } catch {
    return REDACTED
  }
}
