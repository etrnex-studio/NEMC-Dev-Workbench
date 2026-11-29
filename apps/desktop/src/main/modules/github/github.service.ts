import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { GithubLoginStart, GithubRepoView, GithubStatus } from '../../../shared/dto/vcs'
import type { Logger } from '../../infra/logger'
import type { SecretStore } from '../../infra/secret-store'
import type { WebApi } from '../../infra/web-api'
import {
  credentialOf,
  decodeCredential,
  encodeCredential,
  needsRefresh,
  refreshExpired,
  type Credential
} from './github.credential'
import { listUserRepos } from './github.repos'
import {
  createUserRepo,
  fetchUser,
  pollToken,
  refreshGrant,
  requestDeviceCode,
  type CreatedRepo,
  type DeviceCode,
  type GithubUser
} from './github.device'

const TOKEN_KEY = 'github.token'

export interface GithubDeps {
  /** 构建时注入的 OAuth App client ID；为空表示此构建没有配置。 */
  readonly clientId: string
  readonly api: WebApi
  readonly secrets: SecretStore
  readonly openExternal: (url: string) => void
  readonly logger: Logger
  readonly now?: () => number
}

export interface GithubService {
  status(): Promise<GithubStatus>
  startLogin(): Promise<Result<GithubLoginStart>>
  waitLogin(): Promise<Result<GithubStatus>>
  cancelLogin(): void
  logout(): Promise<GithubStatus>
  /** 主进程内部使用（推送、克隆）；不经 IPC 交给界面。快过期时先换新。 */
  token(): Promise<string | null>
  /** 仅按本地凭据判断当前是否处于已登录状态，不发起任何网络刷新请求。 */
  signedIn(): Promise<boolean>
  createRepo(repo: {
    name: string
    private: boolean
    description: string
  }): Promise<Result<CreatedRepo>>
  repos(): Promise<Result<GithubRepoView[]>>
}

interface Flow {
  readonly code: DeviceCode
  intervalMs: number
  cancelled: boolean
  wake: () => void
}

/** 等待一个轮询间隔；取消登录时立即醒来。 */
const nap = (flow: Flow): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, flow.intervalMs)
    flow.wake = () => {
      clearTimeout(timer)
      resolve()
    }
  })

/** 网络异常（断网、超时）转成失败结果，不让异常越过模块边界。 */
async function guard<T>(call: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await call()
  } catch {
    return fail('unknown', '无法连接 GitHub，请检查网络', { code: 'github_network' })
  }
}

const SIGNED_OUT = () =>
  fail('unauthenticated', '请先在设置中登录 GitHub', { code: 'github_signed_out' })
const EXPIRED = () =>
  fail('unauthenticated', 'GitHub 登录已过期，请重新登录', { code: 'github_expired' })

/** 服务的可变状态：已读取的账号、进行中的登录与进行中的令牌刷新。 */
interface State {
  readonly deps: GithubDeps
  readonly now: () => number
  account: GithubUser | null
  flow: Flow | null
  refreshing: Promise<Result<string | null>> | null
}

async function view(state: State, extra: Partial<GithubStatus> = {}): Promise<GithubStatus> {
  return {
    configured: state.deps.clientId !== '',
    account: state.account,
    persistent: await state.deps.secrets.persistent(),
    expired: false,
    unreachable: false,
    ...extra
  }
}

const save = (state: State, c: Credential): Promise<void> =>
  state.deps.secrets.set(TOKEN_KEY, encodeCredential(c))

/** 删除凭据：刷新令牌失效、令牌被撤销或退出登录。 */
async function forget(state: State): Promise<void> {
  await state.deps.secrets.remove(TOKEN_KEY)
  state.account = null
}

/** 用刷新令牌换一对新令牌并保存；GitHub 拒绝时删除凭据。 */
async function renew(state: State, c: Credential): Promise<Result<string | null>> {
  if (!c.refreshToken || refreshExpired(c, state.now())) {
    await forget(state)
    return EXPIRED()
  }
  const { api, clientId, logger } = state.deps
  const refreshToken = c.refreshToken
  const grant = await guard(() => refreshGrant(api, clientId, refreshToken))
  if (!isOk(grant)) {
    if (grant.kind === 'unauthenticated') await forget(state)
    return grant
  }
  const next = credentialOf(grant.value, state.now())
  await save(state, next)
  logger.info('github', '已刷新 GitHub 令牌')
  return ok(next.token)
}

/**
 * 可用的访问令牌：没有登录时为 null；快过期（或 force）时先用刷新令牌换新。
 * 同一时间只换一次：刷新令牌换过即作废，并发去换会互相顶掉。
 * 刷新令牌也失效时删除凭据，结果为 unauthenticated；连不上 GitHub 时为 unknown。
 */
async function accessToken(state: State, force = false): Promise<Result<string | null>> {
  if (state.refreshing) return state.refreshing
  const raw = await state.deps.secrets.get(TOKEN_KEY)
  // 读取期间别的调用可能已经开始换新：再看一次，避免用同一个刷新令牌换两次
  if (state.refreshing) return state.refreshing
  const credential = raw ? decodeCredential(raw) : null
  if (!credential) return ok(null)
  if (!force && !needsRefresh(credential, state.now())) return ok(credential.token)
  state.refreshing = renew(state, credential).finally(() => (state.refreshing = null))
  return state.refreshing
}

/** 读取账号；令牌被提前作废（例如在 GitHub 上撤销）时，有刷新令牌就换一次再试。 */
async function readAccount(state: State, token: string): Promise<GithubStatus> {
  const { api } = state.deps
  let user = await guard(() => fetchUser(api, token))
  if (!isOk(user) && user.kind === 'unauthenticated') {
    const renewed = await accessToken(state, true)
    if (isOk(renewed) && renewed.value) {
      const fresh = renewed.value
      user = await guard(() => fetchUser(api, fresh))
    } else if (!isOk(renewed) && renewed.kind !== 'unauthenticated') {
      return view(state, { unreachable: true })
    }
  }
  if (isOk(user)) {
    state.account = user.value
    return view(state)
  }
  if (user.kind !== 'unauthenticated') return view(state, { unreachable: true })
  await forget(state)
  return view(state, { expired: true })
}

/** 有令牌时读取账号；令牌失效则删除并标记，连不上时只标记。 */
async function status(state: State): Promise<GithubStatus> {
  if (state.deps.clientId === '') return view(state)
  const access = await accessToken(state)
  if (!isOk(access)) {
    return view(
      state,
      access.kind === 'unauthenticated' ? { account: null, expired: true } : { unreachable: true }
    )
  }
  if (!access.value) return view(state, { account: null })
  if (state.account) return view(state)
  return readAccount(state, access.value)
}

/** 轮询到用户完成授权、拒绝、过期或取消为止。 */
async function poll(state: State, current: Flow): Promise<Result<GithubStatus>> {
  const { deps } = state
  while (!current.cancelled && state.now() < current.code.expiresAt) {
    await nap(current)
    if (current.cancelled) break
    const result = await pollToken(deps.api, deps.clientId, current.code.deviceCode)
    if (result.kind === 'pending') continue
    if (result.kind === 'slowDown') {
      current.intervalMs += 5000
      continue
    }
    if (result.kind === 'failed') return result.failure
    await save(state, credentialOf(result.grant, state.now()))
    state.account = null
    deps.logger.info('github', '已完成 GitHub 授权')
    return ok(await status(state))
  }
  return current.cancelled
    ? fail('invalid', '已取消登录', { code: 'cancelled' })
    : fail('invalid', '用户码已过期，请重新登录', { code: 'expired_token' })
}

function cancel(state: State): void {
  if (!state.flow) return
  state.flow.cancelled = true
  state.flow.wake()
  state.flow = null
}

async function start(state: State): Promise<Result<GithubLoginStart>> {
  const { deps } = state
  if (deps.clientId === '') {
    return fail('invalid', '此构建未配置 GitHub 应用', { code: 'not_configured' })
  }
  cancel(state)
  const code = await guard(() => requestDeviceCode(deps.api, deps.clientId, state.now()))
  if (!isOk(code)) return code
  state.flow = {
    code: code.value,
    intervalMs: code.value.intervalMs,
    cancelled: false,
    wake: () => {}
  }
  deps.openExternal(code.value.verificationUri)
  const { userCode, verificationUri, expiresAt } = code.value
  return ok({ userCode, verificationUri, expiresAt })
}

/** 需要令牌的接口：先取可用的令牌（必要时换新），没有登录时提示登录。 */
async function withToken<T>(
  state: State,
  call: (token: string) => Promise<Result<T>>
): Promise<Result<T>> {
  const access = await accessToken(state)
  if (!isOk(access)) return access
  const token = access.value
  return token ? guard(() => call(token)) : SIGNED_OUT()
}

export function createGithubService(deps: GithubDeps): GithubService {
  const state: State = {
    deps,
    now: deps.now ?? Date.now,
    account: null,
    flow: null,
    refreshing: null
  }
  return {
    status: () => status(state),
    startLogin: () => start(state),
    cancelLogin: () => cancel(state),
    async waitLogin() {
      const current = state.flow
      if (!current) return fail('invalid', '没有进行中的登录', { code: 'no_login' })
      const result = await guard(() => poll(state, current))
      if (state.flow === current) state.flow = null
      return result
    },
    async token() {
      const access = await accessToken(state)
      return isOk(access) ? access.value : null
    },
    async signedIn() {
      if (state.deps.clientId === '') return false
      if (state.account) return true
      const raw = await state.deps.secrets.get(TOKEN_KEY)
      const credential = raw ? decodeCredential(raw) : null
      if (!credential) return false
      if (!needsRefresh(credential, state.now())) return true
      return Boolean(credential.refreshToken && !refreshExpired(credential, state.now()))
    },
    createRepo: (repo) => withToken(state, (token) => createUserRepo(deps.api, token, repo)),
    repos: () => withToken(state, (token) => listUserRepos(deps.api, token)),
    async logout() {
      cancel(state)
      await forget(state)
      deps.logger.info('github', '已退出 GitHub 登录')
      return status(state)
    }
  }
}
