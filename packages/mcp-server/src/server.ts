/** MCP 方法的分派：initialize、ping、tools/list、tools/call；与传输方式无关。 */
import {
  errorOf,
  negotiate,
  resultOf,
  RPC_ERRORS,
  type Incoming,
  type ProtocolVersion,
  type RpcRequest,
  type RpcResponse
} from './protocol'
import { errorResult, type ToolDescriptor, type ToolResult } from './tools'

export interface McpClient {
  readonly name: string
  readonly version: string
}

/** 一个会话的协议状态：initialize 之后才知道客户端与协议版本。 */
export interface McpSessionState {
  readonly id?: string
  /** initialize 时从连接 URL 解析出的非敏感查询参数（如 mode、scope）。 */
  readonly query?: Readonly<Record<string, string>>
  client: McpClient | null
  protocolVersion: ProtocolVersion | null
}

export interface ToolCall {
  readonly name: string
  readonly args: unknown
  readonly client: McpClient | null
  readonly sessionId?: string
  readonly session?: McpSessionState
}

export interface McpServerOptions {
  readonly info: { readonly name: string; readonly title: string; readonly version: string }
  /** 发给客户端的使用说明（initialize 的 instructions），可按会话动态生成。 */
  readonly instructions: string | ((session: McpSessionState) => string)
  /** 当前开放的工具；每次 tools/list 都按会话重新取，权限与作用域变化立即反映。 */
  readonly tools: (session: McpSessionState) => readonly ToolDescriptor[]
  /** 调用工具；不认识的工具返回 null（回复协议错误）。 */
  readonly callTool: (call: ToolCall) => Promise<ToolResult | null>
}

export interface McpServer {
  /** 处理一条消息；通知与应答没有回复，返回 null。 */
  handle(incoming: Incoming, session: McpSessionState): Promise<RpcResponse | null>
}

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : ''

function clientOf(params: Readonly<Record<string, unknown>>): McpClient | null {
  const info = params['clientInfo']
  if (typeof info !== 'object' || info === null) return null
  const record = info as Record<string, unknown>
  const name = text(record['name'], 80)
  return name ? { name, version: text(record['version'], 40) } : null
}

function initialize(
  options: McpServerOptions,
  request: RpcRequest,
  session: McpSessionState
): RpcResponse {
  session.client = clientOf(request.params)
  session.protocolVersion = negotiate(request.params['protocolVersion'])
  const instructions =
    typeof options.instructions === 'function'
      ? options.instructions(session)
      : options.instructions
  return resultOf(request.id, {
    protocolVersion: session.protocolVersion,
    capabilities: { tools: { listChanged: true } },
    serverInfo: options.info,
    instructions
  })
}

async function callTool(
  options: McpServerOptions,
  request: RpcRequest,
  session: McpSessionState
): Promise<RpcResponse> {
  const name = request.params['name']
  if (typeof name !== 'string' || !name) {
    return errorOf(request.id, RPC_ERRORS.invalidParams, 'tools/call 缺少工具名称')
  }
  const args = request.params['arguments'] ?? {}
  let result: ToolResult | null
  try {
    result = await options.callTool({
      name,
      args,
      client: session.client,
      session,
      ...(session.id ? { sessionId: session.id } : {})
    })
  } catch {
    result = errorResult('工具执行时发生内部错误')
  }
  if (!result) return errorOf(request.id, RPC_ERRORS.invalidParams, `没有这个工具：${name}`)
  return resultOf(request.id, result)
}

async function dispatch(
  options: McpServerOptions,
  request: RpcRequest,
  session: McpSessionState
): Promise<RpcResponse> {
  switch (request.method) {
    case 'initialize':
      return initialize(options, request, session)
    case 'ping':
      return resultOf(request.id, {})
    case 'tools/list':
      return resultOf(request.id, { tools: options.tools(session) })
    case 'tools/call':
      return callTool(options, request, session)
    default:
      return errorOf(request.id, RPC_ERRORS.methodNotFound, `不支持的方法：${request.method}`)
  }
}

export function createMcpServer(options: McpServerOptions): McpServer {
  return {
    async handle(incoming, session) {
      switch (incoming.kind) {
        case 'request':
          return dispatch(options, incoming.message, session)
        case 'invalid':
          return errorOf(incoming.id, RPC_ERRORS.invalidRequest, '不是有效的 JSON-RPC 消息')
        default:
          // 通知（initialized、cancelled 等）与应答不需要回复
          return null
      }
    }
  }
}
