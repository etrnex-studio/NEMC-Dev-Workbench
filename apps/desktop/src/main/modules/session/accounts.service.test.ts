import { fail, isOk } from '@workbench/shared'
import { describe, expect, it, vi } from 'vitest'
import {
  account,
  active,
  fakeSessions,
  ID_A,
  ID_B,
  ID_NEW,
  memoryStore,
  silentLogger
} from './__fixtures__/fakes'
import { createAccountsService, platformKey, toSessionView } from './accounts.service'
import type { CheckIdentity } from './accounts.service'

function setup(checkIdentity: CheckIdentity = async () => active(account('1'))) {
  const memory = memoryStore()
  const sessions = fakeSessions()
  const publish = vi.fn()
  const check = vi.fn(checkIdentity)
  const onActive = vi.fn()
  let clock = 1_000
  const service = createAccountsService({
    store: memory.store,
    sessions,
    checkIdentity: check,
    onActive,
    publish,
    logger: silentLogger,
    now: () => ++clock
  })
  return { service, memory, sessions, publish, check, onActive }
}

describe('accounts.service', () => {
  it('注册新账号后成为当前账号，文件中不含凭据与平台账号 ID', async () => {
    const { service, memory, publish } = setup()
    const outcome = await service.register(ID_A, 'cookie', account('10001', '甲'))
    expect(outcome).toEqual({ accountId: ID_A, isNew: true })
    const saved = memory.saved()
    expect(saved.activeId).toBe(ID_A)
    expect(saved.accounts[0]).toMatchObject({
      id: ID_A,
      nickname: '甲',
      method: 'cookie',
      alias: null
    })
    expect(JSON.stringify(saved)).not.toContain('10001')
    expect(publish).toHaveBeenCalledWith(
      'session:changed',
      expect.objectContaining({ activeId: ID_A })
    )
  })

  it('同一平台账号再次登录时合并到原账号，并清除新分区', async () => {
    const { service, memory, sessions } = setup()
    await service.register(ID_A, 'cookie', account('10001'))
    const outcome = await service.register(ID_NEW, 'official', account('10001', '新昵称'))
    expect(outcome).toEqual({ accountId: ID_A, isNew: false })
    expect(sessions.copyCookies).toHaveBeenCalledWith(ID_NEW, ID_A)
    expect(sessions.clear).toHaveBeenCalledWith(ID_NEW)
    expect(memory.saved().accounts).toHaveLength(1)
    expect(memory.saved().accounts[0]).toMatchObject({ nickname: '新昵称', method: 'official' })
  })

  it('切换、重命名与移除；移除当前账号后回退到最近使用的账号', async () => {
    const { service, sessions } = setup()
    await service.register(ID_A, 'cookie', account('1'))
    await service.register(ID_B, 'cookie', account('2'))
    expect((await service.switchTo(ID_A)).kind).toBe('ok')
    const renamed = await service.rename(ID_A, '  主号  ')
    expect(isOk(renamed) && renamed.value.accounts[0]?.name).toBe('主号')
    const removed = await service.remove(ID_A)
    expect(sessions.clear).toHaveBeenCalledWith(ID_A)
    expect(isOk(removed) && removed.value.activeId).toBe(ID_B)
    expect((await service.switchTo(ID_A)).kind).toBe('invalid')
  })

  it('切换到状态为有效的账号也重新检查，通过后通知 onActive', async () => {
    const { service, check, onActive } = setup()
    await service.register(ID_A, 'cookie', account('1'))
    await service.register(ID_B, 'cookie', account('2'))
    check.mockClear()
    onActive.mockClear()
    await service.switchTo(ID_A)
    await vi.waitFor(() => expect(onActive).toHaveBeenCalledWith(ID_A))
    expect(check).toHaveBeenCalledWith(ID_A)
  })

  it('刷新会话：未登录映射为已过期，网络异常为状态未知', async () => {
    const results = [fail('unauthenticated', 'x'), fail('unknown', 'y')]
    const { service } = setup(async () => results.shift() ?? fail('unknown', 'z'))
    await service.register(ID_A, 'cookie', account('1'))
    expect((await service.refresh()).accounts[0]?.session.state).toBe('expired')
    expect((await service.refresh()).accounts[0]?.session.state).toBe('unknown')
  })

  it('演示账号再次添加时合并，移除时不触碰会话分区', async () => {
    const { service, sessions } = setup()
    await service.register(ID_A, 'demo', account('demo'))
    expect(await service.register(ID_B, 'demo', account('demo'))).toEqual({
      accountId: ID_A,
      isNew: false
    })
    expect((await service.activeRecord())?.method).toBe('demo')
    await service.remove(ID_A)
    expect(sessions.copyCookies).not.toHaveBeenCalled()
    expect(sessions.clear).not.toHaveBeenCalled()
    expect(await service.activeRecord()).toBeUndefined()
  })

  it('启动时清理残留分区，并修正指向不存在账号的 activeId', async () => {
    const { service, sessions, memory } = setup()
    await service.register(ID_A, 'cookie', account('1'))
    const stale = { ...memory.saved(), activeId: ID_B }
    const restarted = createAccountsService({
      store: memoryStore(stale).store,
      sessions,
      checkIdentity: async () => active(account('1')),
      publish: vi.fn(),
      logger: silentLogger
    })
    await restarted.start()
    expect(sessions.pruneOrphans).toHaveBeenCalledWith([ID_A])
    expect((await restarted.view()).activeId).toBeNull()
  })
})

describe('toSessionView / platformKey', () => {
  it('受限状态带上原因', () => {
    expect(toSessionView(fail('rejected', 'x'), 5)).toEqual({ state: 'unknown', checkedAt: 5 })
    const restricted = {
      kind: 'ok',
      value: { kind: 'restricted', restriction: 'forbidden' }
    } as const
    expect(toSessionView(restricted, 5)).toEqual({
      state: 'restricted',
      restriction: 'forbidden',
      checkedAt: 5
    })
  })

  it('平台键与渠道、账号 ID 一一对应', () => {
    expect(platformKey(account('1'))).toMatch(/^[0-9a-f]{64}$/)
    expect(platformKey(account('1'))).not.toBe(platformKey(account('2')))
    expect(platformKey(account('1'))).not.toBe(
      platformKey({ ...account('1'), channel: 'overseas' })
    )
  })
})
