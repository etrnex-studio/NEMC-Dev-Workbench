import { describe, expect, it, vi } from 'vitest'
import { ok } from '@workbench/shared'
import type { RequestOptions, Transport } from './transport'
import { withReadCache } from './read-cache'

function fakeTransport(): Transport & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    request: vi.fn(async (r: RequestOptions) => {
      calls.push(`${r.method} ${r.path}`)
      return ok({ path: r.path, n: calls.length })
    }),
    download: vi.fn(),
    stream: vi.fn()
  }
}

describe('读请求缓存', () => {
  it('同时发出的相同 GET 只请求一次，返回互不影响的副本', async () => {
    const inner = fakeTransport()
    const t = withReadCache(inner)
    const [a, b] = await Promise.all([
      t.request({ method: 'GET', path: 'items/categories/pe/1' }),
      t.request({ method: 'GET', path: 'items/categories/pe/1' })
    ])
    expect(inner.calls).toEqual(['GET items/categories/pe/1'])
    expect(a).toEqual(b)
    expect(a).not.toBe(b)
    // 组件详情不在缓存规则里：下一次照常请求
    await t.request({ method: 'GET', path: 'items/categories/pe/1' })
    expect(inner.calls).toHaveLength(2)
  })

  it('常量按 TTL 缓存；users/me 在写操作后失效', async () => {
    let now = 0
    const inner = fakeTransport()
    const t = withReadCache(inner, undefined, () => now)
    await t.request({ method: 'GET', path: 'items/mc_consts/' })
    await t.request({ method: 'GET', path: 'users/me' })
    now = 10_000
    await t.request({ method: 'GET', path: 'items/mc_consts/' })
    await t.request({ method: 'GET', path: 'users/me' })
    expect(inner.calls).toEqual(['GET items/mc_consts/', 'GET users/me'])
    await t.request({ method: 'POST', path: 'items/categories/pe/' })
    await t.request({ method: 'GET', path: 'users/me' })
    await t.request({ method: 'GET', path: 'items/mc_consts/' })
    expect(inner.calls.slice(2)).toEqual(['POST items/categories/pe/', 'GET users/me'])
    now = 31 * 60_000
    await t.request({ method: 'GET', path: 'items/mc_consts/' })
    expect(inner.calls.at(-1)).toBe('GET items/mc_consts/')
  })

  it('配置按名称区分，失败结果不缓存', async () => {
    const inner = fakeTransport()
    const t = withReadCache(inner)
    await t.request({ method: 'GET', path: 'setting/common/?name=a' })
    await t.request({ method: 'GET', path: 'setting/common/?name=b' })
    await t.request({ method: 'GET', path: 'setting/common/?name=a' })
    expect(inner.calls).toHaveLength(2)
    inner.request = vi.fn(async () => ({ kind: 'unknown' as const, message: 'x' }))
    await t.request({ method: 'GET', path: 'item-tag/' })
    await t.request({ method: 'GET', path: 'item-tag/' })
    expect(inner.request).toHaveBeenCalledTimes(2)
  })

  it('单次未缓存 GET 不调用 structuredClone；带独立 signal 时不与并发请求合并', async () => {
    const payload = { id: 'item-1', nested: [1, 2, 3] }
    const inner: Transport = {
      request: vi.fn(async () => ok(payload)),
      download: vi.fn(),
      stream: vi.fn()
    }
    const cloneSpy = vi.spyOn(globalThis, 'structuredClone')
    try {
      const t = withReadCache(inner)
      const single = await t.request({ method: 'GET', path: 'items/categories/pe/1' })
      expect(single).toEqual(ok(payload))
      expect(single.kind === 'ok' && single.value).toBe(payload)
      expect(cloneSpy).not.toHaveBeenCalled()

      // 命中缓存的规则返回隔离副本
      const cached = await t.request({ method: 'GET', path: 'users/me' })
      expect(cached.kind === 'ok' && cached.value).not.toBe(payload)
      expect(cloneSpy).toHaveBeenCalled()

      // 带 signal 的请求绕过 inflight 合并，避免调用方中止影响同路请求
      const ac = new AbortController()
      await Promise.all([
        t.request({ method: 'GET', path: 'items/categories/pe/2' }),
        t.request({ method: 'GET', path: 'items/categories/pe/2', signal: ac.signal })
      ])
      expect(inner.request).toHaveBeenCalledTimes(4)
    } finally {
      cloneSpy.mockRestore()
    }
  })
})
