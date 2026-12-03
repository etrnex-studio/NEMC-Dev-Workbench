import { describe, expect, it, vi } from 'vitest'
import { classify } from './protocol'
import { createMcpServer, type McpSessionState } from './server'
import { textResult, type ToolDescriptor } from './tools'

const TOOL: ToolDescriptor = {
  name: 'echo',
  title: '回声',
  description: '原样返回',
  inputSchema: { type: 'object', properties: {} }
}

function setup() {
  const callTool = vi.fn(async (call: { name: string; args: unknown }) =>
    call.name === 'echo' ? textResult(JSON.stringify(call.args)) : null
  )
  const server = createMcpServer({
    info: { name: 'test', title: '测试', version: '1.0.0' },
    instructions: '说明',
    tools: () => [TOOL],
    callTool
  })
  const session: McpSessionState = { client: null, protocolVersion: null }
  const send = (message: unknown) => server.handle(classify(message), session)
  return { send, session, callTool }
}

const request = (id: number, method: string, params?: unknown) => ({
  jsonrpc: '2.0',
  id,
  method,
  ...(params === undefined ? {} : { params })
})

describe('createMcpServer', () => {
  it('initialize 记下客户端并协商版本', async () => {
    const { send, session } = setup()
    const reply = await send(
      request(1, 'initialize', {
        protocolVersion: '2025-06-18',
        clientInfo: { name: 'claude-code', version: '2.0.0' }
      })
    )
    expect(reply).toMatchObject({
      id: 1,
      result: {
        protocolVersion: '2025-06-18',
        capabilities: { tools: { listChanged: true } },
        instructions: '说明'
      }
    })
    expect(session.client).toEqual({ name: 'claude-code', version: '2.0.0' })
  })

  it('不认识的协议版本回复最新的一个', async () => {
    const { send } = setup()
    const reply = await send(request(1, 'initialize', { protocolVersion: '1999-01-01' }))
    expect(reply).toMatchObject({ result: { protocolVersion: '2025-11-25' } })
  })

  it('tools/list 与 tools/call', async () => {
    const { send, session, callTool } = setup()
    expect(await send(request(2, 'tools/list'))).toMatchObject({ result: { tools: [TOOL] } })
    const reply = await send(request(3, 'tools/call', { name: 'echo', arguments: { a: 1 } }))
    expect(reply).toMatchObject({ result: { content: [{ type: 'text', text: '{"a":1}' }] } })
    expect(callTool).toHaveBeenCalledWith({ name: 'echo', args: { a: 1 }, client: null, session })
  })

  it('按会话 query 动态返回独立的 instructions 与 tools/list', async () => {
    const server = createMcpServer({
      info: { name: 'scoped', title: 'Scoped', version: '1.0.0' },
      instructions: (s) => `scope=${s.query?.['scope'] ?? 'none'}`,
      tools: (s) => (s.query?.['scope'] === 'ui' ? [TOOL] : []),
      callTool: async () => null
    })
    const sUi: McpSessionState = { client: null, protocolVersion: null, query: { scope: 'ui' } }
    const sNone: McpSessionState = { client: null, protocolVersion: null }
    expect(await server.handle(classify(request(1, 'initialize', {})), sUi)).toMatchObject({
      result: { instructions: 'scope=ui' }
    })
    expect(await server.handle(classify(request(2, 'initialize', {})), sNone)).toMatchObject({
      result: { instructions: 'scope=none' }
    })
    expect(await server.handle(classify(request(3, 'tools/list')), sUi)).toMatchObject({
      result: { tools: [TOOL] }
    })
    expect(await server.handle(classify(request(4, 'tools/list')), sNone)).toMatchObject({
      result: { tools: [] }
    })
  })

  it('不认识的工具与方法回复协议错误', async () => {
    const { send } = setup()
    expect(await send(request(4, 'tools/call', { name: 'nope' }))).toMatchObject({
      error: { code: -32602 }
    })
    expect(await send(request(5, 'resources/list'))).toMatchObject({ error: { code: -32601 } })
  })

  it('工具抛错时回复工具失败，而不是协议错误', async () => {
    const server = createMcpServer({
      info: { name: 't', title: 't', version: '1' },
      instructions: '',
      tools: () => [],
      callTool: () => Promise.reject(new Error('boom'))
    })
    const reply = await server.handle(classify(request(1, 'tools/call', { name: 'x' })), {
      client: null,
      protocolVersion: null
    })
    expect(reply).toMatchObject({ result: { isError: true } })
  })

  it('通知没有回复，无效消息回复 invalid request', async () => {
    const { send } = setup()
    expect(await send({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull()
    expect(await send({ jsonrpc: '1.0', id: 1, method: 'ping' })).toMatchObject({
      error: { code: -32600 }
    })
    expect(await send({ jsonrpc: '2.0', id: 1, method: 'ping', params: 3 })).toMatchObject({
      error: { code: -32600 }
    })
  })
})
