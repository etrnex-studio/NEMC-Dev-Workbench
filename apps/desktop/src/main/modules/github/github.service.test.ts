import { describe, expect, it, vi } from 'vitest'
import type { SecretStore } from '../../infra/secret-store'
import type { WebApi, WebApiResponse } from '../../infra/web-api'
import { createGithubService } from './github.service'

const json = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {}
): WebApiResponse => ({
  status,
  text: JSON.stringify(body),
  headers
})

/** 按地址依次返回预设响应的假 GitHub。 */
function fakeApi(script: Record<string, WebApiResponse[]>): WebApi & { calls: string[] } {
  const calls: string[] = []
  const api = (async (url: string) => {
    calls.push(url)
    const next = script[url]?.shift()
    if (!next) throw new Error(`没有预设响应：${url}`)
    return next
  }) as WebApi & { calls: string[] }
  api.calls = calls
  return api
}

function memorySecrets(initial: Record<string, string> = {}): SecretStore {
  const map = new Map(Object.entries(initial))
  return {
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => void map.set(k, v),
    remove: async (k) => void map.delete(k),
    persistent: async () => true
  }
}

const logger = { debug() {}, info() {}, warn() {}, error() {} }
const DEVICE = 'https://github.com/login/device/code'
const TOKEN = 'https://github.com/login/oauth/access_token'
const USER = 'https://api.github.com/user'
const user = json(
  200,
  {
    login: 'steve',
    name: 'Steve',
    avatar_url: 'https://a/x.png',
    html_url: 'https://github.com/steve'
  },
  { 'x-oauth-scopes': 'repo, workflow' }
)

describe('GitHub 设备码登录', () => {
  it('没有配置 client ID 时不发请求', async () => {
    const api = fakeApi({})
    const github = createGithubService({
      clientId: '',
      api,
      secrets: memorySecrets(),
      openExternal: vi.fn(),
      logger
    })
    expect(await github.status()).toMatchObject({ configured: false, account: null })
    expect(await github.startLogin()).toMatchObject({ code: 'not_configured' })
    expect(api.calls).toEqual([])
  })

  it('申请用户码、打开验证页，轮询到授权后保存令牌并读取账号', async () => {
    const api = fakeApi({
      [DEVICE]: [
        json(200, {
          device_code: 'd',
          user_code: 'ABCD-1234',
          verification_uri: 'https://github.com/login/device',
          expires_in: 900,
          interval: 0
        })
      ],
      [TOKEN]: [
        json(200, { error: 'authorization_pending' }),
        json(200, { error: 'slow_down' }),
        json(200, { access_token: 'gho_x', scope: 'repo,workflow' })
      ],
      [USER]: [user]
    })
    const secrets = memorySecrets()
    const openExternal = vi.fn()
    const github = createGithubService({ clientId: 'cid', api, secrets, openExternal, logger })
    const start = await github.startLogin()
    expect(start).toMatchObject({ kind: 'ok', value: { userCode: 'ABCD-1234' } })
    expect(openExternal).toHaveBeenCalledWith('https://github.com/login/device')
    vi.useFakeTimers()
    const waiting = github.waitLogin()
    await vi.runAllTimersAsync()
    vi.useRealTimers()
    expect(await waiting).toMatchObject({
      kind: 'ok',
      value: { account: { login: 'steve', scopes: ['repo', 'workflow'] } }
    })
    expect(await github.token()).toBe('gho_x')
  })

  it('拒绝授权、取消与未启用设备码流程', async () => {
    const denied = fakeApi({
      [DEVICE]: [json(200, { device_code: 'd', user_code: 'U', expires_in: 900, interval: 0 })],
      [TOKEN]: [json(200, { error: 'access_denied' })]
    })
    const github = createGithubService({
      clientId: 'cid',
      api: denied,
      secrets: memorySecrets(),
      openExternal: vi.fn(),
      logger
    })
    await github.startLogin()
    expect(await github.waitLogin()).toMatchObject({ code: 'access_denied' })

    const slow = fakeApi({
      [DEVICE]: [json(200, { device_code: 'd', user_code: 'U', expires_in: 900, interval: 60 })]
    })
    const cancelled = createGithubService({
      clientId: 'cid',
      api: slow,
      secrets: memorySecrets(),
      openExternal: vi.fn(),
      logger
    })
    await cancelled.startLogin()
    const waiting = cancelled.waitLogin()
    cancelled.cancelLogin()
    expect(await waiting).toMatchObject({ code: 'cancelled' })

    const disabled = fakeApi({ [DEVICE]: [json(200, { error: 'device_flow_disabled' })] })
    const off = createGithubService({
      clientId: 'cid',
      api: disabled,
      secrets: memorySecrets(),
      openExternal: vi.fn(),
      logger
    })
    expect(await off.startLogin()).toMatchObject({ code: 'device_flow_disabled' })
  })

  it('已保存的令牌失效时删除并标记；连不上时只标记', async () => {
    const secrets = memorySecrets({ 'github.token': 'old' })
    const revoked = createGithubService({
      clientId: 'cid',
      api: fakeApi({ [USER]: [json(401, {})] }),
      secrets,
      openExternal: vi.fn(),
      logger
    })
    expect(await revoked.status()).toMatchObject({ expired: true, account: null })
    expect(await secrets.get('github.token')).toBeNull()

    const offline = createGithubService({
      clientId: 'cid',
      api: fakeApi({}),
      secrets: memorySecrets({ 'github.token': 't' }),
      openExternal: vi.fn(),
      logger
    })
    expect(await offline.status()).toMatchObject({ unreachable: true, expired: false })
  })

  it('退出登录删除本地令牌', async () => {
    const secrets = memorySecrets({ 'github.token': 't' })
    const github = createGithubService({
      clientId: 'cid',
      api: fakeApi({ [USER]: [user] }),
      secrets,
      openExternal: vi.fn(),
      logger
    })
    expect((await github.status()).account?.login).toBe('steve')
    expect((await github.logout()).account).toBeNull()
    expect(await secrets.get('github.token')).toBeNull()
  })
})

describe('GitHub 令牌刷新', () => {
  const HOUR = 3600_000
  const grant = (token: string, refresh: string) =>
    json(200, {
      access_token: token,
      scope: '',
      expires_in: 28800,
      refresh_token: refresh,
      refresh_token_expires_in: 15897600
    })
  const stored = (expiresAt: number, refreshExpiresAt = expiresAt + 180 * 24 * HOUR) =>
    JSON.stringify({ token: 'ghu_old', refreshToken: 'ghr_old', expiresAt, refreshExpiresAt })
  const setup = (api: WebApi, secrets: SecretStore, clock: { t: number }) =>
    createGithubService({
      clientId: 'cid',
      api,
      secrets,
      openExternal: vi.fn(),
      logger,
      now: () => clock.t
    })

  it('没到期时直接用；快到期时换新并保存轮换后的刷新令牌，并发只换一次', async () => {
    const clock = { t: 0 }
    const secrets = memorySecrets({ 'github.token': stored(8 * HOUR) })
    const api = fakeApi({ [TOKEN]: [grant('ghu_new', 'ghr_new')] })
    const github = setup(api, secrets, clock)
    expect(await github.token()).toBe('ghu_old')
    expect(api.calls).toEqual([])
    clock.t = 8 * HOUR - 60_000
    expect(await Promise.all([github.token(), github.token()])).toEqual(['ghu_new', 'ghu_new'])
    expect(api.calls).toEqual([TOKEN])
    expect(JSON.parse((await secrets.get('github.token')) ?? '{}')).toMatchObject({
      token: 'ghu_new',
      refreshToken: 'ghr_new',
      expiresAt: clock.t + 8 * HOUR
    })
  })

  it('刷新令牌被拒或已过期时删除凭据，提示重新登录', async () => {
    const clock = { t: 9 * HOUR }
    const secrets = memorySecrets({ 'github.token': stored(8 * HOUR) })
    const api = fakeApi({ [TOKEN]: [json(200, { error: 'bad_refresh_token' })] })
    expect(await setup(api, secrets, clock).status()).toMatchObject({
      expired: true,
      account: null
    })
    expect(await secrets.get('github.token')).toBeNull()

    const old = memorySecrets({ 'github.token': stored(8 * HOUR, 10 * HOUR) })
    const none = fakeApi({})
    const late = setup(none, old, { t: 11 * HOUR })
    expect(await late.repos()).toMatchObject({ code: 'github_expired' })
    expect(none.calls).toEqual([])
  })

  it('令牌被提前作废时用刷新令牌换一次再读账号', async () => {
    const clock = { t: 0 }
    const secrets = memorySecrets({ 'github.token': stored(8 * HOUR) })
    const api = fakeApi({
      [USER]: [json(401, {}), user],
      [TOKEN]: [grant('ghu_new', 'ghr_new')]
    })
    expect((await setup(api, secrets, clock).status()).account?.login).toBe('steve')
    expect(api.calls).toEqual([USER, TOKEN, USER])
  })

  it('signedIn 仅按本地凭据判断，快过期时也不发网络刷新请求', async () => {
    const clock = { t: 9 * HOUR }
    const api = fakeApi({})
    const refreshable = setup(api, memorySecrets({ 'github.token': stored(8 * HOUR) }), clock)
    expect(await refreshable.signedIn()).toBe(true)
    expect(api.calls).toEqual([])

    const expired = setup(
      api,
      memorySecrets({ 'github.token': stored(8 * HOUR, 8.5 * HOUR) }),
      clock
    )
    expect(await expired.signedIn()).toBe(false)
    expect(api.calls).toEqual([])

    const empty = setup(api, memorySecrets(), clock)
    expect(await empty.signedIn()).toBe(false)
    expect(api.calls).toEqual([])
  })
})
