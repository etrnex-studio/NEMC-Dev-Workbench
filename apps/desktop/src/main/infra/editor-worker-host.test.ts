/** editor-worker-host 单元测试：环境过滤、旧进程退出隔离、超时熔断重启、队列上限与 dispose 保护。 */
import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RenderSceneOptions } from '@etrnex-studio/jsonui-engine'
import type { Logger } from './logger'

class FakeUtilityProcess extends EventEmitter {
  killed = false
  throwOnPost: Error | null = null
  readonly sent: Array<{ id: number; kind: string }> = []
  postMessage(data: { id: number; kind: string }): void {
    if (this.throwOnPost) throw this.throwOnPost
    this.sent.push(data)
  }
  kill(): boolean {
    this.killed = true
    return true
  }
}

const forked: Array<{
  proc: FakeUtilityProcess
  opts: { serviceName?: string; env?: Record<string, string>; execArgv?: string[] }
}> = []

vi.mock('electron', () => ({
  utilityProcess: {
    fork: vi.fn(
      (
        _path: string,
        _args: string[],
        opts: { serviceName?: string; env?: Record<string, string>; execArgv?: string[] }
      ) => {
        const proc = new FakeUtilityProcess()
        forked.push({ proc, opts })
        return proc
      }
    )
  }
}))

import { createEditorWorkerHost } from './editor-worker-host'

const silent: Logger = { debug() {}, info() {}, warn: vi.fn(), error() {} }
const dummyRenderOpts = {
  packRoots: [],
  screenPath: 'ui/test.json'
} as unknown as RenderSceneOptions

describe('createEditorWorkerHost', () => {
  const savedEnv = { ...process.env }

  beforeEach(() => {
    forked.length = 0
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) delete process.env[key]
    }
    Object.assign(process.env, savedEnv)
  })

  it('启动子进程时剥离敏感令牌环境变量，并完成正常渲染与缓存失效请求', async () => {
    process.env.NEMC_MCP_TOKEN = 'secret-mcp'
    process.env.MCWB_MCP_TOKEN = 'secret-mcwb'
    process.env.GITHUB_TOKEN = 'secret-gh'
    process.env.SAFE_TEST_FLAG = 'keep-me'

    const host = createEditorWorkerHost(silent)
    const p = host.renderScene(dummyRenderOpts)
    expect(forked).toHaveLength(1)
    const env = forked[0]?.opts.env ?? {}
    expect(env.NEMC_MCP_TOKEN).toBeUndefined()
    expect(env.MCWB_MCP_TOKEN).toBeUndefined()
    expect(env.GITHUB_TOKEN).toBeUndefined()
    expect(env.SAFE_TEST_FLAG).toBe('keep-me')

    const reqId = forked[0]?.proc.sent[0]?.id ?? 0
    forked[0]?.proc.emit('message', { id: reqId, ok: true, result: { width: 100 } })
    expect(await p).toEqual({ width: 100 })

    const inv = host.invalidatePack('/pack')
    const invId = forked[0]?.proc.sent[1]?.id ?? 0
    forked[0]?.proc.emit('message', { id: invId, ok: true, result: null })
    await expect(inv).resolves.toBeUndefined()
    host.dispose()
  })

  it('超时后终止并置空卡死子进程，后续请求拉起新进程且不受旧进程延迟 exit 影响', async () => {
    const host = createEditorWorkerHost(silent)
    const timedOutReq = host.renderScene(dummyRenderOpts)
    const firstProc = forked[0]?.proc
    expect(firstProc).toBeDefined()

    const timeoutAssertion = expect(timedOutReq).rejects.toThrow('超时')
    await vi.advanceTimersByTimeAsync(12_000)
    await timeoutAssertion
    expect(firstProc?.killed).toBe(true)

    // 发起新请求应拉起第二个 worker。
    const nextReq = host.renderScene(dummyRenderOpts)
    expect(forked).toHaveLength(2)
    const secondProc = forked[1]?.proc
    expect(secondProc).toBeDefined()

    // 旧进程异步发出 exit 事件，不应影响新进程上的在途请求。
    firstProc?.emit('exit', 1)
    const nextId = secondProc?.sent[0]?.id ?? 0
    secondProc?.emit('message', { id: nextId, ok: true, result: { width: 200 } })
    expect(await nextReq).toEqual({ width: 200 })
    host.dispose()
  })

  it('达到 pending 上限时立即拒绝，postMessage 同步抛错时清理 pending', async () => {
    const host = createEditorWorkerHost(silent)
    const inflight: Array<Promise<unknown>> = []
    for (let i = 0; i < 64; i++) {
      inflight.push(host.renderScene(dummyRenderOpts).catch(() => 'rejected'))
    }
    await expect(host.renderScene(dummyRenderOpts)).rejects.toThrow('队列已满')
    host.dispose()
    await Promise.all(inflight)

    const host2 = createEditorWorkerHost(silent)
    const first = host2.renderScene(dummyRenderOpts)
    const proc2 = forked[forked.length - 1]?.proc
    if (proc2) {
      proc2.emit('message', { id: proc2.sent[0]?.id, ok: true, result: { width: 1 } })
      await first
      proc2.throwOnPost = new Error('pipe closed')
      await expect(host2.renderScene(dummyRenderOpts)).rejects.toThrow('pipe closed')
    }
    host2.dispose()
  })

  it('dispose 之后调用直接拒绝且不再 fork 僵尸子进程', async () => {
    const host = createEditorWorkerHost(silent)
    host.dispose()
    await expect(host.renderScene(dummyRenderOpts)).rejects.toThrow('已关闭')
    await expect(host.invalidatePack()).resolves.toBeUndefined()
    expect(forked).toHaveLength(0)
  })

  it('为子进程配置旧生代堆上限并在空闲超时后自动回收、下次请求按需重建', async () => {
    const host = createEditorWorkerHost(silent)
    const p1 = host.renderScene(dummyRenderOpts)
    expect(forked[0]?.opts.execArgv).toContain('--max-old-space-size=256')
    const firstProc = forked[0]?.proc
    firstProc?.emit('message', { id: firstProc.sent[0]?.id, ok: true, result: { width: 64 } })
    expect(await p1).toEqual({ width: 64 })

    host.scheduleIdleTerminate?.(5_000)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(firstProc?.killed).toBe(true)

    const p2 = host.renderScene(dummyRenderOpts)
    expect(forked).toHaveLength(2)
    const secondProc = forked[1]?.proc
    secondProc?.emit('message', { id: secondProc.sent[0]?.id, ok: true, result: { width: 128 } })
    expect(await p2).toEqual({ width: 128 })
    host.dispose()
  })
})
