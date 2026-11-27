import {
  SESSION_LIFETIME_SECONDS,
  SIGNED_IN_ROUTES,
  type IdentityStatus,
  type PlatformAccount
} from '@workbench/nemc-api'
import {
  fail,
  isOk,
  missingSessionCookies,
  ok,
  parseCookieHeader,
  REQUIRED_SESSION_COOKIES,
  type ParsedCookieHeader,
  type Result
} from '@workbench/shared'
import { LOGIN_FAILURE, type LoginOutcome } from '../../../shared/dto/accounts'
import type { Logger } from '../../infra/logger'
import type { PlatformSessions } from '../../infra/platform-session'
import type { Publish } from '../../ipc/events'
import type { LoginSignal, LoginWindow } from '../../windows/login-window'
import type { AccountsService, CheckIdentity } from './accounts.service'

export interface LoginDeps {
  sessions: Pick<PlatformSessions, 'writeCookies' | 'clear'>
  checkIdentity: CheckIdentity
  /** 演示平台上的身份查询，不经过任何会话分区。 */
  checkDemoIdentity: () => Promise<Result<IdentityStatus>>
  register: AccountsService['register']
  openLoginWindow: (accountId: string) => LoginWindow
  publish: Publish
  logger: Logger
  newId?: () => string
  now?: () => number
  timeoutMs?: number
}

export interface LoginService {
  withCookie(header: string): Promise<Result<LoginOutcome>>
  official(): Promise<Result<LoginOutcome>>
  /** 添加演示账号：数据来自内置的演示平台，不访问网络。 */
  demo(): Promise<Result<LoginOutcome>>
  cancel(): void
}

interface Ctx {
  deps: LoginDeps
  newId: () => string
  now: () => number
  timeoutMs: number
  pending?: { cancel: () => void }
}

const LOGIN_TIMEOUT_MS = 15 * 60_000

/** 出现会话 Cookie 或进入登录后的路由时，才值得调用 /users/me 确认。 */
export function isCompletionSignal(signal: LoginSignal): boolean {
  if (signal.type === 'cookie') {
    return !signal.removed && (REQUIRED_SESSION_COOKIES as readonly string[]).includes(signal.name)
  }
  if (signal.type !== 'navigate') return false
  const hash = URL.canParse(signal.url) ? new URL(signal.url).hash : ''
  return SIGNED_IN_ROUTES.some((route) => hash.startsWith(route))
}

/** 秒级过期时间；文本没有给出有效期或已过期时，沿用平台续期的时长。 */
export function cookieExpiry(parsed: ParsedCookieHeader, nowMs: number): number {
  const now = Math.floor(nowMs / 1000)
  const fromAttributes =
    parsed.maxAgeSeconds !== undefined
      ? now + parsed.maxAgeSeconds
      : parsed.expiresAt !== undefined
        ? Math.floor(parsed.expiresAt / 1000)
        : undefined
  return fromAttributes !== undefined && fromAttributes > now
    ? fromAttributes
    : now + SESSION_LIFETIME_SECONDS
}

function toLoginAccount(result: Result<IdentityStatus>): Result<PlatformAccount> {
  if (!isOk(result)) {
    return result.kind === 'unauthenticated' ? fail('unauthenticated', '会话无效或已过期') : result
  }
  if (result.value.kind === 'active') return ok(result.value.account)
  const { restriction } = result.value
  return fail('rejected', `账号受限：${restriction}`, {
    code: `${LOGIN_FAILURE.restrictedPrefix}${restriction}`
  })
}

async function finishLogin(
  ctx: Ctx,
  id: string,
  login: { method: 'cookie' | 'official'; result: Result<PlatformAccount> }
): Promise<Result<LoginOutcome>> {
  ctx.deps.logger.info('login', `${login.method} 登录校验结果：${login.result.kind}`)
  if (!isOk(login.result)) {
    await ctx.deps.sessions.clear(id)
    return login.result
  }
  return ok(await ctx.deps.register(id, login.method, login.result.value))
}

async function withCookie(ctx: Ctx, header: string): Promise<Result<LoginOutcome>> {
  const parsed = parseCookieHeader(header)
  if (!parsed.cookies.length) {
    return fail('invalid', '没有识别到 Cookie', { code: LOGIN_FAILURE.noCookies })
  }
  const missing = missingSessionCookies(parsed.cookies.map((c) => c.name))
  if (missing.length) {
    return fail('invalid', `缺少必需的 Cookie：${missing.join('、')}`, {
      code: LOGIN_FAILURE.missingCookies
    })
  }
  const id = ctx.newId()
  try {
    await ctx.deps.sessions.writeCookies(id, parsed.cookies, cookieExpiry(parsed, ctx.now()))
  } catch (error) {
    await ctx.deps.sessions.clear(id)
    throw error
  }
  const result = toLoginAccount(await ctx.deps.checkIdentity(id))
  return finishLogin(ctx, id, { method: 'cookie', result })
}

/** 等待用户在登录窗口中完成登录；关闭窗口、取消或超时都以失败结束，并关闭窗口。 */
function watchLogin(ctx: Ctx, id: string, window: LoginWindow): Promise<Result<PlatformAccount>> {
  return new Promise((resolve) => {
    let done = false
    let verifying = false
    const finish = (result: Result<PlatformAccount>): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      if (ctx.pending === pending) ctx.pending = undefined
      window.close()
      resolve(result)
    }
    const pending = {
      cancel: () => finish(fail('invalid', '已取消登录', { code: LOGIN_FAILURE.cancelled }))
    }
    const timer = setTimeout(
      () => finish(fail('invalid', '登录超时', { code: LOGIN_FAILURE.timeout })),
      ctx.timeoutMs
    )
    ctx.pending = pending
    ctx.deps.publish('login:progress', { stage: 'waiting' })
    window.onSignal((signal) => {
      if (signal.type === 'closed') return pending.cancel()
      if (done || verifying || !isCompletionSignal(signal)) return
      verifying = true
      ctx.deps.publish('login:progress', { stage: 'verifying' })
      void ctx.deps.checkIdentity(id).then((status) => {
        verifying = false
        const result = toLoginAccount(status)
        // 还没登录完成：继续等待下一个信号
        if (result.kind === 'unauthenticated')
          ctx.deps.publish('login:progress', { stage: 'waiting' })
        else finish(result)
      })
    })
  })
}

async function official(ctx: Ctx): Promise<Result<LoginOutcome>> {
  if (ctx.pending) return fail('invalid', '登录窗口已经打开', { code: LOGIN_FAILURE.busy })
  const id = ctx.newId()
  const result = await watchLogin(ctx, id, ctx.deps.openLoginWindow(id))
  return finishLogin(ctx, id, { method: 'official', result })
}

async function demo(ctx: Ctx): Promise<Result<LoginOutcome>> {
  const result = toLoginAccount(await ctx.deps.checkDemoIdentity())
  if (!isOk(result)) return result
  return ok(await ctx.deps.register(ctx.newId(), 'demo', result.value))
}

export function createLoginService(deps: LoginDeps): LoginService {
  const ctx: Ctx = {
    deps,
    newId: deps.newId ?? (() => crypto.randomUUID()),
    now: deps.now ?? Date.now,
    timeoutMs: deps.timeoutMs ?? LOGIN_TIMEOUT_MS
  }
  return {
    withCookie: (header) => withCookie(ctx, header),
    official: () => official(ctx),
    demo: () => demo(ctx),
    cancel: () => ctx.pending?.cancel()
  }
}
