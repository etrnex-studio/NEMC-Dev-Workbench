import { fail, ok, type Result } from '@workbench/shared'
import type { WebApi } from '../../infra/web-api'
import type { TokenGrant } from './github.credential'
import { GITHUB_SCOPES, GITHUB_API_HEADERS } from './github.scopes'

/** GitHub OAuth 设备码流程的协议部分：申请用户码、轮询令牌、刷新令牌、读取账号。 */

export interface DeviceCode {
  readonly deviceCode: string
  readonly userCode: string
  readonly verificationUri: string
  readonly expiresAt: number
  readonly intervalMs: number
}

type Json = Record<string, unknown>
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown, fallback: number): number => (typeof v === 'number' ? v : fallback)
const seconds = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)

function parse(text: string): Json {
  try {
    const value: unknown = JSON.parse(text)
    return value && typeof value === 'object' ? (value as Json) : {}
  } catch {
    return {}
  }
}

const form = (fields: Record<string, string>) => ({
  method: 'POST' as const,
  headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(fields).toString()
})

const MESSAGES: Readonly<Record<string, string>> = {
  device_flow_disabled: 'GitHub 应用没有启用设备码流程（Enable Device Flow）',
  incorrect_client_credentials: 'GitHub 应用的 Client ID 不正确',
  expired_token: '用户码已过期，请重新登录',
  access_denied: '已在 GitHub 上拒绝授权',
  unsupported_grant_type: 'GitHub 不接受此授权方式',
  incorrect_device_code: '设备码无效，请重新登录'
}

const failure = (error: string) =>
  fail('rejected', MESSAGES[error] ?? `GitHub 返回错误：${error}`, { code: error })

export async function requestDeviceCode(
  api: WebApi,
  clientId: string,
  now: number
): Promise<Result<DeviceCode>> {
  const res = await api(
    'https://github.com/login/device/code',
    form({ client_id: clientId, scope: GITHUB_SCOPES.join(' ') })
  )
  const body = parse(res.text)
  if (res.status !== 200 || !str(body['device_code']))
    return failure(str(body['error']) || `http_${res.status}`)
  return ok({
    deviceCode: str(body['device_code']),
    userCode: str(body['user_code']),
    verificationUri: str(body['verification_uri']) || 'https://github.com/login/device',
    expiresAt: now + num(body['expires_in'], 900) * 1000,
    intervalMs: num(body['interval'], 5) * 1000
  })
}

/** 一次轮询：pending 表示用户还没有完成；slowDown 时调用方把间隔加 5 秒。 */
export type PollResult =
  | { readonly kind: 'granted'; readonly grant: TokenGrant }
  | { readonly kind: 'pending' }
  | { readonly kind: 'slowDown' }
  | { readonly kind: 'failed'; readonly failure: ReturnType<typeof failure> }

/** 令牌响应：应用开启令牌过期时还带刷新令牌与两者的有效期。 */
function grantOf(body: Json): TokenGrant | null {
  const token = str(body['access_token'])
  if (!token) return null
  return {
    token,
    scopes: str(body['scope']).split(/[ ,]+/).filter(Boolean),
    refreshToken: str(body['refresh_token']) || null,
    expiresIn: seconds(body['expires_in']),
    refreshExpiresIn: seconds(body['refresh_token_expires_in'])
  }
}

/**
 * 用刷新令牌换一对新令牌（设备码流程得到的令牌不需要 client secret）；旧的随即失效。
 * GitHub 拒绝时为 unauthenticated（刷新令牌过期或被撤销，只能重新登录）。
 */
export async function refreshGrant(
  api: WebApi,
  clientId: string,
  refreshToken: string
): Promise<Result<TokenGrant>> {
  const res = await api(
    'https://github.com/login/oauth/access_token',
    form({ client_id: clientId, grant_type: 'refresh_token', refresh_token: refreshToken })
  )
  const body = parse(res.text)
  const grant = grantOf(body)
  if (grant) return ok(grant)
  const error = str(body['error']) || `http_${res.status}`
  return res.status >= 500
    ? fail('unknown', 'GitHub 暂时不可用，请稍后再试', { code: error })
    : fail('unauthenticated', 'GitHub 登录已过期，请重新登录', { code: error })
}

export async function pollToken(
  api: WebApi,
  clientId: string,
  deviceCode: string
): Promise<PollResult> {
  const res = await api(
    'https://github.com/login/oauth/access_token',
    form({
      client_id: clientId,
      device_code: deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code'
    })
  )
  const body = parse(res.text)
  const grant = grantOf(body)
  if (grant) return { kind: 'granted', grant }
  const error = str(body['error'])
  if (error === 'authorization_pending') return { kind: 'pending' }
  if (error === 'slow_down') return { kind: 'slowDown' }
  return { kind: 'failed', failure: failure(error || `http_${res.status}`) }
}

export interface GithubUser {
  readonly login: string
  readonly name: string
  readonly avatarUrl: string
  readonly profileUrl: string
  readonly scopes: readonly string[]
}

// 头像只接受 GitHub 头像域名（界面的 CSP 也只放行这一个）
const avatar = (url: string): string =>
  url.startsWith('https://avatars.githubusercontent.com/') ? url : ''

/** 读取令牌对应的账号；401 表示令牌已失效。 */
export async function fetchUser(api: WebApi, token: string): Promise<Result<GithubUser>> {
  const res = await api('https://api.github.com/user', {
    headers: { ...GITHUB_API_HEADERS, Authorization: `Bearer ${token}` }
  })
  if (res.status === 401)
    return fail('unauthenticated', 'GitHub 授权已失效', { code: 'token_invalid' })
  if (res.status !== 200)
    return fail('unknown', `GitHub 返回状态 ${res.status}`, { code: `http_${res.status}` })
  const body = parse(res.text)
  return ok({
    login: str(body['login']),
    name: str(body['name']),
    avatarUrl: avatar(str(body['avatar_url'])),
    profileUrl: str(body['html_url']),
    scopes: (res.headers['x-oauth-scopes'] ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  })
}

export interface CreatedRepo {
  readonly fullName: string
  readonly cloneUrl: string
  readonly htmlUrl: string
}

/** 在当前账号下创建仓库；422 表示同名仓库已存在或名称不合法。 */
export async function createUserRepo(
  api: WebApi,
  token: string,
  repo: { name: string; private: boolean; description: string }
): Promise<Result<CreatedRepo>> {
  const res = await api('https://api.github.com/user/repos', {
    method: 'POST',
    headers: {
      ...GITHUB_API_HEADERS,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ ...repo, auto_init: false })
  })
  const body = parse(res.text)
  if (res.status === 401)
    return fail('unauthenticated', 'GitHub 授权已失效', { code: 'token_invalid' })
  if (res.status === 422) {
    return fail('invalid', '仓库名已存在或不合法，请换一个名称', { code: 'repo_exists' })
  }
  if (res.status !== 201) {
    return fail('rejected', str(body['message']) || `GitHub 返回状态 ${res.status}`, {
      code: `http_${res.status}`
    })
  }
  return ok({
    fullName: str(body['full_name']),
    cloneUrl: str(body['clone_url']),
    htmlUrl: str(body['html_url'])
  })
}
