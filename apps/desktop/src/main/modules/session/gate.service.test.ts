import { createNemcClient } from '@workbench/nemc-api'
import { createDemoPlatform } from '@workbench/nemc-api/demo'
import { fail, ok } from '@workbench/shared'
import { describe, expect, it, vi } from 'vitest'
import { fakeSessions, fakeWindow, memoryStore, silentLogger } from './__fixtures__/fakes'
import { createGateFactory } from './gate.service'
import { createSessionModule } from './index'

const client = createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch })
const logger = { debug() {}, info: vi.fn(), warn() {}, error() {} }

describe('平台访问门槛', () => {
  it('真实账号的写操作直接发出，按日志分类记录端点名与结果', async () => {
    const gate = createGateFactory({
      activeClient: async () => ok({ client, demo: false }),
      logger
    })
    const call = vi.fn(async () => ok(null))
    expect(await gate('webapp').write('deleteItem', call)).toEqual(ok(null))
    expect(call).toHaveBeenCalledWith(client)
    expect(logger.info).toHaveBeenLastCalledWith('webapp', '写操作 deleteItem：ok')
    await gate('marketing').write('postFlashSaleApply', async () => ok(null))
    expect(logger.info).toHaveBeenLastCalledWith('marketing', '写操作 postFlashSaleApply：ok')
  })

  it('演示账号的写操作放行并记录端点名；读操作直接发出', async () => {
    const gate = createGateFactory({
      activeClient: async () => ok({ client, demo: true }),
      logger
    })('webapp')
    expect(await gate.write('readMail', async () => ok(1))).toEqual(ok(1))
    expect(logger.info).toHaveBeenLastCalledWith('webapp', '写操作 readMail：ok（演示）')
    expect(await gate.read((c) => c.flashSale.history())).toMatchObject({ kind: 'ok' })
    expect(await gate.demo()).toBe(true)
  })

  it('没有登录时读写都返回未登录', async () => {
    const gate = createGateFactory({
      activeClient: async () => fail('unauthenticated', 'x', { code: 'signed_out' }),
      logger
    })('webapp')
    expect((await gate.read(async () => ok(1))).kind).toBe('unauthenticated')
    expect((await gate.write('readMail', async () => ok(1))).kind).toBe('unauthenticated')
    expect(await gate.demo()).toBeNull()
  })

  it('会话模块在无账号时返回带 signed_out 失败码的 unauthenticated', async () => {
    const sessions = { ...fakeSessions(), partitionFor: (id: string) => id, fetchFor: () => fetch }
    const mod = createSessionModule({
      store: memoryStore().store,
      sessions,
      openLoginWindow: () => fakeWindow(),
      publish: () => undefined,
      logger: silentLogger
    })
    const readResult = await mod.gate('webapp').read(async () => ok(1))
    expect(readResult).toMatchObject({ kind: 'unauthenticated', code: 'signed_out' })
    const writeResult = await mod.gate('webapp').write('readMail', async () => ok(1))
    expect(writeResult).toMatchObject({ kind: 'unauthenticated', code: 'signed_out' })
    expect(await mod.gate('webapp').demo()).toBeNull()
  })
})
