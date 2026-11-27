import { fail, ok, type Result } from '@workbench/shared'
import type { IdentityStatus } from '@workbench/nemc-api'
import { describe, expect, it, vi } from 'vitest'
import {
  account,
  active,
  fakeSessions,
  fakeWindow,
  ID_NEW,
  silentLogger
} from './__fixtures__/fakes'
import { cookieExpiry, createLoginService, isCompletionSignal } from './login.service'

function setup(identity: () => Promise<Result<IdentityStatus>>) {
  const sessions = fakeSessions()
  const window = fakeWindow()
  const register = vi.fn(async (id: string) => ({ accountId: id, isNew: true }))
  const publish = vi.fn()
  const service = createLoginService({
    sessions,
    checkIdentity: vi.fn(identity),
    checkDemoIdentity: async () => active(account('demo')),
    register,
    openLoginWindow: () => window,
    publish,
    logger: silentLogger,
    newId: () => ID_NEW,
    now: () => 1_700_000_000_000,
    timeoutMs: 50
  })
  return { service, sessions, window, register, publish }
}

const SESSION = 'NTES_SESS=secret-value; S_INFO=a; P_INFO=b'

describe('Cookie 登录', () => {
  it('写入分区并校验通过后注册账号', async () => {
    const { service, sessions, register } = setup(async () => active(account('1')))
    expect(await service.withCookie(`Cookie: ${SESSION}`)).toEqual(
      ok({ accountId: ID_NEW, isNew: true })
    )
    expect(sessions.writeCookies).toHaveBeenCalledWith(
      ID_NEW,
      expect.arrayContaining([{ name: 'NTES_SESS', value: 'secret-value' }]),
      1_700_000_000 + 432_000
    )
    expect(register).toHaveBeenCalledWith(ID_NEW, 'cookie', account('1'))
  })

  it('没有 Cookie 或缺少必需项时不写分区，错误信息不含 Cookie 值', async () => {
    const { service, sessions } = setup(async () => active(account('1')))
    expect(await service.withCookie('  ;; ')).toMatchObject({ code: 'no_cookies' })
    const missing = await service.withCookie('S_INFO=secret-value')
    expect(missing).toMatchObject({ kind: 'invalid', code: 'missing_cookies' })
    expect(JSON.stringify(missing)).not.toContain('secret-value')
    expect(sessions.writeCookies).not.toHaveBeenCalled()
  })

  it('会话无效或账号受限时清除分区', async () => {
    const expired = setup(async () => fail('unauthenticated', 'no_login'))
    expect((await expired.service.withCookie(SESSION)).kind).toBe('unauthenticated')
    expect(expired.sessions.clear).toHaveBeenCalledWith(ID_NEW)
    const restricted = setup(async () => ok({ kind: 'restricted', restriction: 'notRegistered' }))
    expect(await restricted.service.withCookie(SESSION)).toMatchObject({
      kind: 'rejected',
      code: 'restricted.notRegistered'
    })
    expect(restricted.register).not.toHaveBeenCalled()
  })
})

describe('官方登录', () => {
  it('出现会话 Cookie 后校验，未完成时继续等待，完成后关闭窗口', async () => {
    const results = [fail('unauthenticated', 'x'), active(account('1'))]
    const { service, window, register, publish } = setup(async () => results.shift()!)
    const pending = service.official()
    window.emit({ type: 'navigate', url: 'https://mcdev.webapp.163.com/#/login' })
    window.emit({ type: 'cookie', name: 'NTES_SESS', removed: false })
    await vi.waitFor(() =>
      expect(publish).toHaveBeenCalledWith('login:progress', { stage: 'waiting' })
    )
    window.emit({ type: 'navigate', url: 'https://mcdev.webapp.163.com/#/checkin' })
    expect(await pending).toEqual(ok({ accountId: ID_NEW, isNew: true }))
    expect(window.closed).toBe(true)
    expect(register).toHaveBeenCalledWith(ID_NEW, 'official', account('1'))
  })

  it('关闭窗口、取消、超时都会清除分区；同时只能有一个登录窗口', async () => {
    const closed = setup(async () => active(account('1')))
    const first = closed.service.official()
    expect(await closed.service.official()).toMatchObject({ code: 'busy' })
    closed.window.close()
    expect(await first).toMatchObject({ code: 'cancelled' })
    expect(closed.sessions.clear).toHaveBeenCalledWith(ID_NEW)

    const cancelled = setup(async () => active(account('1')))
    const second = cancelled.service.official()
    cancelled.service.cancel()
    expect(await second).toMatchObject({ code: 'cancelled' })

    const timedOut = setup(async () => active(account('1')))
    expect(await timedOut.service.official()).toMatchObject({ code: 'timeout' })
    expect(timedOut.window.closed).toBe(true)
  })
})

describe('演示账号', () => {
  it('不写分区，直接以演示身份注册', async () => {
    const { service, sessions, register } = setup(async () => fail('unknown', 'x'))
    expect(await service.demo()).toEqual(ok({ accountId: ID_NEW, isNew: true }))
    expect(register).toHaveBeenCalledWith(ID_NEW, 'demo', account('demo'))
    expect(sessions.writeCookies).not.toHaveBeenCalled()
  })
})

describe('纯函数', () => {
  it('完成信号：新增会话 Cookie 或进入登录后的路由', () => {
    expect(isCompletionSignal({ type: 'cookie', name: 'NTES_SESS', removed: false })).toBe(true)
    expect(isCompletionSignal({ type: 'cookie', name: 'NTES_SESS', removed: true })).toBe(false)
    expect(isCompletionSignal({ type: 'cookie', name: 'other', removed: false })).toBe(false)
    expect(isCompletionSignal({ type: 'navigate', url: 'https://x.163.com/#/square' })).toBe(true)
    expect(isCompletionSignal({ type: 'navigate', url: 'bad' })).toBe(false)
  })

  it('有效期：优先 Max-Age，其次 Expires，已过期时用默认时长', () => {
    const now = 1_700_000_000_000
    expect(cookieExpiry({ cookies: [], invalid: 0, maxAgeSeconds: 60 }, now)).toBe(1_700_000_060)
    expect(cookieExpiry({ cookies: [], invalid: 0, expiresAt: now + 5000 }, now)).toBe(
      1_700_000_005
    )
    expect(cookieExpiry({ cookies: [], invalid: 0, maxAgeSeconds: 0 }, now)).toBe(1_700_432_000)
  })
})
