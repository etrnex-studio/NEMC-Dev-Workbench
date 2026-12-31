import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { ok } from '@workbench/shared'
import type { Logger } from '../infra/logger'
import { createIpcRouter, createRouteCaller, defineRoute } from './router'

type Handler = (event: { senderFrame: { url: string } | null }, raw: unknown) => Promise<unknown>

const silent: Logger = { debug() {}, info() {}, warn() {}, error() {} }

function setup() {
  const handlers = new Map<string, Handler>()
  const router = createIpcRouter({
    ipcMain: { handle: (channel: string, fn: Handler) => void handlers.set(channel, fn) } as never,
    logger: silent,
    isTrustedSender: (url) => url.startsWith('app://trusted')
  })
  const call = (channel: string, raw: unknown, url = 'app://trusted/index.html') =>
    handlers.get(channel)?.({ senderFrame: { url } }, raw)
  return { router, call }
}

const echoRoute = defineRoute({
  channel: 'app:open-external',
  schema: z.object({ url: z.string() }),
  handle: () => ok(null)
})

describe('createIpcRouter', () => {
  it('校验通过时返回处理结果', async () => {
    const { router, call } = setup()
    router.register([echoRoute])
    expect(await call('app:open-external', { url: 'https://example.com' })).toEqual({
      kind: 'ok',
      value: null
    })
  })

  it('参数不合法或来源不受信任时，不调用处理函数', async () => {
    const { router, call } = setup()
    router.register([echoRoute])
    expect(await call('app:open-external', { url: 1 })).toMatchObject({ kind: 'invalid' })
    expect(await call('app:open-external', { url: 'x' }, 'https://evil.test')).toMatchObject({
      kind: 'invalid'
    })
  })

  it('参数校验失败时返回脱敏后的字段路径与原因，绝不回显原始输入值', async () => {
    const { router, call } = setup()
    const secret = 'secret-raw-token-value-9988'
    router.register([
      defineRoute({
        channel: 'app:open-external',
        schema: z.object({
          url: z.string().regex(/^https:\/\//),
          count: z.number().int(),
          mode: z.enum(['a', 'b'])
        }),
        handle: () => ok(null)
      })
    ])
    const res = await call('app:open-external', {
      url: secret,
      count: secret,
      mode: secret
    })
    expect(res).toMatchObject({ kind: 'invalid', code: 'invalid_request' })
    const message = (res as { message: string }).message
    expect(message).toContain('url:')
    expect(message).toContain('count:')
    expect(message).toContain('mode:')
    expect(JSON.stringify(res)).not.toContain(secret)
  })

  it('超过 10 条 Zod 错误时仅展示前 10 条并标注总数', async () => {
    const { router, call } = setup()
    const fields = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`f${i}`, z.number()]))
    router.register([
      defineRoute({
        channel: 'app:open-external',
        schema: z.object({ url: z.string(), ...fields }),
        handle: () => ok(null)
      })
    ])
    const bad = {
      url: 'https://example.com',
      ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`f${i}`, 'bad']))
    }
    const res = await call('app:open-external', bad)
    const message = (res as { message: string }).message
    expect(message).toContain('f0:')
    expect(message).toContain('f9:')
    expect(message).not.toContain('f10:')
    expect(message).toContain('共 12 项')
  })

  it('超长未知键名在报错格式化时被截断至安全总长', async () => {
    const { router, call } = setup()
    router.register([
      defineRoute({
        channel: 'app:open-external',
        schema: z.object({ url: z.string() }).strict(),
        handle: () => ok(null)
      })
    ])
    const longKey = `k_${'a'.repeat(2000)}`
    const res = await call('app:open-external', { url: 'https://example.com', [longKey]: 1 })
    expect(res).toMatchObject({ kind: 'invalid', code: 'invalid_request' })
    expect((res as { message: string }).message.length).toBeLessThan(1100)
  })

  it('处理函数抛出异常时返回 internal，不泄露异常内容', async () => {
    const { router, call } = setup()
    router.register([
      defineRoute({
        channel: 'settings:get',
        schema: z.null(),
        handle: () => {
          throw new Error('secret detail')
        }
      })
    ])
    expect(await call('settings:get', null)).toEqual({
      kind: 'internal',
      message: '内部错误，详情见日志'
    })
  })

  it('禁止重复注册同一通道', () => {
    const { router } = setup()
    router.register([echoRoute])
    expect(() => router.register([echoRoute])).toThrow('重复注册')
  })
})

describe('createRouteCaller', () => {
  it('进程内调用同样校验参数', async () => {
    const call = createRouteCaller([echoRoute], silent)
    expect(await call('app:open-external', { url: 'https://example.com' })).toEqual(ok(null))
    expect(await call('app:open-external', { url: 1 } as never)).toMatchObject({ kind: 'invalid' })
    expect(await call('settings:get', null)).toMatchObject({ kind: 'internal' })
  })
})
