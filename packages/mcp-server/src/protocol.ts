/** MCP 的 JSON-RPC 2.0 消息与协议版本（modelcontextprotocol.io 的规范）。 */

/**
 * 支持的协议版本（有 initialize 与会话的一代），新的在前；客户端请求的版本不在其中时回复最新的一个。
 * 更新的无状态协议（没有 initialize）不支持：带它的版本头回复 400，客户端会改用 initialize 重新连接。
 */
export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'] as const
export type ProtocolVersion = (typeof PROTOCOL_VERSIONS)[number]

export const RPC_ERRORS = {
  parse: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
  internal: -32603
} as const

export type RequestId = string | number

export interface RpcRequest {
  readonly id: RequestId
  readonly method: string
  readonly params: Readonly<Record<string, unknown>>
}

interface RpcNotification {
  readonly method: string
  readonly params: Readonly<Record<string, unknown>>
}

export type RpcResponse =
  | { readonly jsonrpc: '2.0'; readonly id: RequestId | null; readonly result: unknown }
  | {
      readonly jsonrpc: '2.0'
      readonly id: RequestId | null
      readonly error: { readonly code: number; readonly message: string }
    }

/** 一条收到的消息：请求、通知、客户端对服务端请求的应答（本服务不发请求，忽略），或无法识别。 */
export type Incoming =
  | { readonly kind: 'request'; readonly message: RpcRequest }
  | { readonly kind: 'notification'; readonly message: RpcNotification }
  | { readonly kind: 'response' }
  | { readonly kind: 'invalid'; readonly id: RequestId | null }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isId = (value: unknown): value is RequestId =>
  typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))

export function classify(raw: unknown): Incoming {
  if (!isRecord(raw) || raw['jsonrpc'] !== '2.0') return { kind: 'invalid', id: null }
  const id = isId(raw['id']) ? raw['id'] : null
  const method = raw['method']
  if (typeof method !== 'string') {
    return 'result' in raw || 'error' in raw ? { kind: 'response' } : { kind: 'invalid', id }
  }
  const params = raw['params'] === undefined ? {} : raw['params']
  if (!isRecord(params)) return { kind: 'invalid', id }
  if (!('id' in raw)) return { kind: 'notification', message: { method, params } }
  return id === null
    ? { kind: 'invalid', id: null }
    : { kind: 'request', message: { id, method, params } }
}

export const resultOf = (id: RequestId, result: unknown): RpcResponse => ({
  jsonrpc: '2.0',
  id,
  result
})

export const errorOf = (id: RequestId | null, code: number, message: string): RpcResponse => ({
  jsonrpc: '2.0',
  id,
  error: { code, message }
})

export function negotiate(requested: unknown): ProtocolVersion {
  return PROTOCOL_VERSIONS.find((v) => v === requested) ?? PROTOCOL_VERSIONS[0]
}

export const isSupportedVersion = (value: string): boolean =>
  PROTOCOL_VERSIONS.some((v) => v === value)
