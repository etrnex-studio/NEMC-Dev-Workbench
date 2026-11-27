import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMcpHttp, type McpHttp } from './http'
import { createMcpServer } from './server'
import { runStdioBridge } from './stdio-bridge'
import { textResult } from './tools'

const TOKEN = 'bridge-token'
const servers: Server[] = []

afterEach(async () => {
  for (const s of servers.splice(0)) await new Promise((r) => s.close(r))
})

async function freePort(): Promise<number> {
  const probe = createServer()
  await new Promise<void>((r) => probe.listen(0, '127.0.0.1', r))
  const { port } = probe.address() as AddressInfo
  await new Promise((r) => probe.close(r))
  return port
}

async function serve(port: number): Promise<McpHttp> {
  const mcp = createMcpHttp({
    server: createMcpServer({
      info: { name: 'workbench', title: 'W', version: '1' },
      instructions: '在线说明',
      tools: () => [
        { name: 'echo', title: 'echo', description: 'e', inputSchema: { type: 'object' } }
      ],
      callTool: async ({ args }) => textResult(JSON.stringify(args))
    }),
    token: () => TOKEN,
    port: () => port
  })
  const server = createServer((req, res) => mcp.handle(req, res))
  servers.push(server)
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r))
  return mcp
}

/** 模拟客户端的标准输入：按需推入一行，end 表示关闭。 */
function stdin() {
  const items: string[] = []
  let wake: (() => void) | null = null
  let ended = false
  return {
    push(message: unknown) {
      items.push(JSON.stringify(message))
      wake?.()
    },
    raw(line: string) {
      items.push(line)
      wake?.()
    },
    end() {
      ended = true
      wake?.()
    },
    async *[Symbol.asyncIterator]() {
      for (;;) {
        if (items.length) yield items.shift()!
        else if (ended) return
        else await new Promise<void>((r) => (wake = r))
      }
    }
  }
}

function bridge(port: number, options: { token?: string; fetch?: typeof fetch } = {}) {
  const input = stdin()
  const out: Record<string, unknown>[] = []
  const done = runStdioBridge({
    url: `http://127.0.0.1:${port}/mcp`,
    token: options.token ?? TOKEN,
    lines: input,
    write: (line) => out.push(JSON.parse(line) as Record<string, unknown>),
    log: () => {},
    fallback: { info: { name: 'fallback', title: 'F', version: '0' }, instructions: '离线说明' },
    retryMs: 30,
    ...(options.fetch ? { fetch: options.fetch } : {})
  })
  const reply = (id: number) =>
    vi.waitFor(() => {
      const found = out.find((m) => m['id'] === id)
      if (!found) throw new Error(`no reply ${id}`)
      return found
    })
  return { input, out, done, reply }
}

const initialize = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-06-18', clientInfo: { name: 'claude-ai', version: '1' } }
}
const list = (id: number) => ({ jsonrpc: '2.0', id, method: 'tools/list' })
const call = (id: number) => ({
  jsonrpc: '2.0',
  id,
  method: 'tools/call',
  params: { name: 'echo', arguments: { a: 1 } }
})

describe('runStdioBridge', () => {
  it('在线时转发请求与通知，关闭时结束会话', async () => {
    const port = await freePort()
    const mcp = await serve(port)
    const b = bridge(port)
    b.input.push(initialize)
    b.input.push({ jsonrpc: '2.0', method: 'notifications/initialized' })
    b.input.push(list(2))
    b.input.push(call(3))
    expect(await b.reply(1)).toMatchObject({ result: { serverInfo: { name: 'workbench' } } })
    expect(await b.reply(2)).toMatchObject({ result: { tools: [{ name: 'echo' }] } })
    expect(await b.reply(3)).toMatchObject({ result: { content: [{ text: '{"a":1}' }] } })
    expect(mcp.sessions()).toMatchObject([{ client: { name: 'claude-ai' }, calls: 1 }])
    await vi.waitFor(() => expect(mcp.sessions()[0]?.streaming).toBe(true))
    mcp.notify('notifications/tools/list_changed')
    await vi.waitFor(() =>
      expect(b.out.some((m) => m['method'] === 'notifications/tools/list_changed')).toBe(true)
    )
    b.input.end()
    await b.done
    expect(mcp.sessions()).toHaveLength(0)
  })

  it('工作台没有运行时代为回复，启动后自动连上并通知工具变化', async () => {
    const port = await freePort()
    const b = bridge(port)
    b.input.push(initialize)
    expect(await b.reply(1)).toMatchObject({
      result: {
        serverInfo: { name: 'fallback' },
        instructions: '离线说明',
        protocolVersion: '2025-06-18'
      }
    })
    b.input.push(list(2))
    b.input.push(call(3))
    expect(await b.reply(2)).toMatchObject({ result: { tools: [] } })
    expect(await b.reply(3)).toMatchObject({ result: { isError: true } })
    await serve(port)
    await vi.waitFor(() =>
      expect(b.out.some((m) => m['method'] === 'notifications/tools/list_changed')).toBe(true)
    )
    b.input.push(list(4))
    expect(await b.reply(4)).toMatchObject({ result: { tools: [{ name: 'echo' }] } })
    b.input.end()
    await b.done
  })

  it('会话过期时重新连接并重发', async () => {
    const port = await freePort()
    await serve(port)
    let expireNext = false
    const flaky: typeof fetch = async (input, init) => {
      const headers = new Headers(init?.headers)
      if (expireNext && init?.method === 'POST' && headers.get('mcp-session-id')) {
        expireNext = false
        return new Response(null, { status: 404 })
      }
      return fetch(input, init)
    }
    const b = bridge(port, { fetch: flaky })
    b.input.push(initialize)
    await b.reply(1)
    expireNext = true
    b.input.push(call(2))
    expect(await b.reply(2)).toMatchObject({ result: { content: [{ text: '{"a":1}' }] } })
    b.input.end()
    await b.done
  })

  it('令牌不对时 initialize 回复错误，之后的请求也回复同样的说明', async () => {
    const port = await freePort()
    await serve(port)
    const b = bridge(port, { token: 'wrong' })
    b.input.push(initialize)
    expect(await b.reply(1)).toMatchObject({ error: { code: -32001 } })
    b.input.push(list(2))
    expect(await b.reply(2)).toMatchObject({ error: { code: -32001 } })
    b.input.end()
    await b.done
  })

  it('无法解析的行回复解析错误，空行忽略', async () => {
    const port = await freePort()
    const b = bridge(port)
    b.input.raw('')
    b.input.raw('{oops')
    await vi.waitFor(() =>
      expect(b.out).toEqual([
        expect.objectContaining({ error: expect.objectContaining({ code: -32700 }) })
      ])
    )
    b.input.end()
    await b.done
  })
})
