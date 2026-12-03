import { createServer, request as httpRequest, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { createMcpHttp } from './http'
import { createMcpServer } from './server'
import { createSessionTable } from './sessions'
import { textResult } from './tools'

const TOKEN = 'secret-token'
let server: Server | null = null

async function start(limits?: { body?: number; sessions?: number }) {
  let port = 0
  const mcp = createMcpHttp({
    server: createMcpServer({
      info: { name: 't', title: 't', version: '1' },
      instructions: '',
      tools: () => [],
      callTool: async () => textResult('ok')
    }),
    token: () => TOKEN,
    port: () => port,
    ...(limits ? { limits } : {})
  })
  server = createServer((req, res) => mcp.handle(req, res))
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve))
  port = (server.address() as AddressInfo).port
  return { mcp, url: `http://127.0.0.1:${port}/mcp`, port }
}

afterEach(async () => {
  const current = server
  if (current) await new Promise((resolve) => current.close(resolve))
  server = null
})

const auth = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }
const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(url, { method: 'POST', headers: { ...auth, ...headers }, body: JSON.stringify(body) })
const initialize = { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }

async function open(url: string): Promise<string> {
  const res = await post(url, initialize)
  expect(res.status).toBe(200)
  return res.headers.get('mcp-session-id') ?? ''
}

describe('createMcpHttp', () => {
  it('没有令牌或令牌不对时拒绝', async () => {
    const { url } = await start()
    expect((await fetch(url, { method: 'POST', body: '{}' })).status).toBe(401)
    expect((await post(url, initialize, { Authorization: 'Bearer wrong' })).status).toBe(401)
  })

  it('拒绝带 Origin 的请求与其他 Host', async () => {
    const { url, port } = await start()
    expect((await post(url, initialize, { Origin: 'https://evil.example' })).status).toBe(403)
    const status = await new Promise<number>((resolve) => {
      const req = httpRequest(
        { port, host: '127.0.0.1', path: '/mcp', method: 'POST', headers: { Host: 'evil:80' } },
        (res) => resolve(res.statusCode ?? 0)
      )
      req.end()
    })
    expect(status).toBe(403)
  })

  it('initialize 建立会话，之后的请求要带会话头', async () => {
    const { url, mcp } = await start()
    const session = await open(url)
    expect(session).toMatch(/^[0-9a-f-]{36}$/)
    const list = { jsonrpc: '2.0', id: 2, method: 'tools/list' }
    expect((await post(url, list)).status).toBe(400)
    expect((await post(url, list, { 'Mcp-Session-Id': 'nope' })).status).toBe(404)
    const ok = await post(url, list, { 'Mcp-Session-Id': session })
    expect(await ok.json()).toMatchObject({ id: 2, result: { tools: [] } })
    expect(mcp.sessions()).toHaveLength(1)
  })

  it('通知回复 202；DELETE 结束会话', async () => {
    const { url, mcp } = await start()
    const session = await open(url)
    const note = await post(
      url,
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { 'Mcp-Session-Id': session }
    )
    expect(note.status).toBe(202)
    const del = await fetch(url, {
      method: 'DELETE',
      headers: { ...auth, 'Mcp-Session-Id': session }
    })
    expect(del.status).toBe(200)
    expect(mcp.sessions()).toHaveLength(0)
  })

  it('请求体的格式、大小与协议版本', async () => {
    const { url } = await start({ body: 64 })
    const bad = await fetch(url, { method: 'POST', headers: auth, body: '{not json' })
    expect(bad.status).toBe(400)
    expect((await post(url, initialize, { 'Content-Type': 'text/plain' })).status).toBe(415)
    expect((await post(url, { ...initialize, params: { pad: 'x'.repeat(200) } })).status).toBe(413)
    expect((await post(url, initialize, { 'MCP-Protocol-Version': '1999-01-01' })).status).toBe(400)
  })

  it('无状态的新版本探测回复 400（不是 404 或 405），客户端据此改用 initialize', async () => {
    const { url } = await start()
    const probe = { jsonrpc: '2.0', id: 1, method: 'server/discover' }
    expect((await post(url, probe, { 'MCP-Protocol-Version': '2026-07-28' })).status).toBe(400)
  })

  it('GET 通知流收到工具列表变化', async () => {
    const { url, mcp } = await start()
    const session = await open(url)
    const res = await fetch(url, {
      headers: { ...auth, Accept: 'text/event-stream', 'Mcp-Session-Id': session }
    })
    expect(res.headers.get('content-type')).toBe('text/event-stream')
    const reader = res.body?.getReader()
    await reader?.read()
    mcp.notify('notifications/tools/list_changed')
    const chunk = await reader?.read()
    expect(new TextDecoder().decode(chunk?.value)).toContain('tools/list_changed')
    mcp.closeAll()
  })

  it('会话超出上限时淘汰最久未用的', async () => {
    const { url, mcp } = await start({ sessions: 2 })
    const first = await open(url)
    await open(url)
    await open(url)
    expect(mcp.sessions().map((s) => s.id)).not.toContain(first)
  })

  it('其他路径与方法', async () => {
    const { url } = await start()
    expect((await fetch(url.replace('/mcp', '/other'), { headers: auth })).status).toBe(404)
    expect((await fetch(url, { method: 'PUT', headers: auth })).status).toBe(405)
  })

  it('并发会话按 URL 查询参数隔离 tools/list 与 instructions 且过滤敏感键', async () => {
    let port = 0
    const mcp = createMcpHttp({
      server: createMcpServer({
        info: { name: 't', title: 't', version: '1' },
        instructions: (s) => `${s.query?.['mode'] ?? 'def'}:${s.query?.['scope'] ?? ''}`,
        tools: (s) =>
          s.query?.['scope'] === 'studio_ui'
            ? [{ name: 'ui_tool', title: 'UI', description: 'UI', inputSchema: { type: 'object' } }]
            : [],
        callTool: async () => textResult('ok')
      }),
      token: () => TOKEN,
      port: () => port,
      allowedQueryKeys: ['mode', 'scope']
    })
    server = createServer((req, res) => mcp.handle(req, res))
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve))
    port = (server.address() as AddressInfo).port
    const base = `http://127.0.0.1:${port}/mcp`

    const r1 = await post(`${base}?mode=compact&scope=studio_ui&token=leak`, initialize)
    const s1 = r1.headers.get('mcp-session-id') ?? ''
    expect(await r1.json()).toMatchObject({ result: { instructions: 'compact:studio_ui' } })

    const r2 = await post(`${base}?mode=full`, initialize)
    const s2 = r2.headers.get('mcp-session-id') ?? ''
    expect(await r2.json()).toMatchObject({ result: { instructions: 'full:' } })

    const listReq = { jsonrpc: '2.0', id: 2, method: 'tools/list' }
    const l1 = (await (await post(base, listReq, { 'Mcp-Session-Id': s1 })).json()) as {
      result: { tools: Array<{ name: string }> }
    }
    const l2 = (await (await post(base, listReq, { 'Mcp-Session-Id': s2 })).json()) as {
      result: { tools: Array<{ name: string }> }
    }
    expect(l1.result.tools.map((t) => t.name)).toEqual(['ui_tool'])
    expect(l2.result.tools).toEqual([])
    const info1 = mcp.sessions().find((s) => s.id === s1)
    expect(info1?.query).toEqual({ mode: 'compact', scope: 'studio_ui' })
  })

  it('所有会话都在执行请求时，新 initialize 返回 503 而不突破上限', async () => {
    let port = 0
    let release!: () => void
    const blocked = new Promise<void>((resolve) => {
      release = resolve
    })
    let entered!: () => void
    const started = new Promise<void>((resolve) => {
      entered = resolve
    })
    const mcp = createMcpHttp({
      server: createMcpServer({
        info: { name: 't', title: 't', version: '1' },
        instructions: '',
        tools: () => [
          { name: 'slow', title: 'slow', description: '', inputSchema: { type: 'object' } }
        ],
        callTool: async () => {
          entered()
          await blocked
          return textResult('ok')
        }
      }),
      token: () => TOKEN,
      port: () => port,
      limits: { sessions: 1 }
    })
    server = createServer((req, res) => mcp.handle(req, res))
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve))
    port = (server.address() as AddressInfo).port
    const url = `http://127.0.0.1:${port}/mcp`

    const sid = await open(url)
    const inflight = post(
      url,
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'slow', arguments: {} } },
      { 'Mcp-Session-Id': sid }
    )
    await started

    const overflow = await post(url, initialize)
    expect(overflow.status).toBe(503)
    expect(await overflow.json()).toMatchObject({
      error: { message: '会话数已达上限，请稍后重试' }
    })
    expect(mcp.sessions()).toHaveLength(1)

    release()
    expect((await inflight).status).toBe(200)
  })
})

describe('createSessionTable', () => {
  it('没有通知流且闲置过久的会话自动结束', () => {
    let at = 0
    const table = createSessionTable(8, { now: () => at, idleMs: 100 })
    const idle = table.create()
    const watched = table.create()
    if (!idle || !watched) throw new Error('expected sessions')
    watched.stream = {} as never
    at = 101
    expect(table.get(idle.id)).toBeUndefined()
    expect(table.all().map((s) => s.id)).toEqual([watched.id])
  })

  it('达到上限时不淘汰正在执行请求（inFlight > 0）的活跃会话', () => {
    let at = 10
    const table = createSessionTable(2, { now: () => at, idleMs: 100 })
    const busy = table.create()
    if (!busy) throw new Error('expected busy')
    busy.inFlight = 1
    at = 20
    const idle = table.create()
    if (!idle) throw new Error('expected idle')
    at = 30
    const newest = table.create()
    if (!newest) throw new Error('expected newest')
    expect(table.get(busy.id)).toBeDefined()
    expect(table.get(idle.id)).toBeUndefined()
    expect(table.get(newest.id)).toBeDefined()
  })

  it('全部会话均在执行中时 create 返回 null', () => {
    const table = createSessionTable(2)
    const a = table.create()
    const b = table.create()
    if (!a || !b) throw new Error('expected sessions')
    a.inFlight = 1
    b.inFlight = 1
    expect(table.create()).toBeNull()
    expect(table.all()).toHaveLength(2)
  })

  it('淘汰空闲会话时优先淘汰未开启通知流的会话', () => {
    let at = 10
    const table = createSessionTable(2, { now: () => at, idleMs: 1000 })
    const streaming = table.create()
    if (!streaming) throw new Error('expected streaming')
    streaming.stream = { end: () => undefined } as never
    at = 20
    const plain = table.create()
    if (!plain) throw new Error('expected plain')
    at = 30
    const newest = table.create()
    if (!newest) throw new Error('expected newest')
    expect(table.get(streaming.id)).toBeDefined()
    expect(table.get(plain.id)).toBeUndefined()
    expect(table.get(newest.id)).toBeDefined()
  })
})
