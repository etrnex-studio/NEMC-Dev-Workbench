/**
 * MCP 的 Streamable HTTP 传输，只给本机监听用：校验 Host（防 DNS 重绑定）、拒绝浏览器来源、核对访问令牌；
 * POST 直接回复 JSON，GET 打开通知流（推送工具列表变化），DELETE 结束会话。
 */
import { createHash, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  classify,
  errorOf,
  isSupportedVersion,
  RPC_ERRORS,
  type Incoming,
  type RpcResponse
} from './protocol'
import type { McpServer } from './server'
import { createSessionTable, infoOf, type Session, type SessionInfo } from './sessions'

export const MCP_PATH = '/mcp'
const BODY_LIMIT = 4 * 1024 * 1024
const SESSION_LIMIT = 32
const KEEPALIVE_MS = 25_000

export interface McpHttpOptions {
  readonly server: McpServer
  /** 当前的访问令牌；换令牌后旧令牌立即失效。 */
  readonly token: () => string
  /** 实际监听的端口，用来校验 Host。 */
  readonly port: () => number
  readonly limits?: { readonly body?: number; readonly sessions?: number }
  /** 允许在 initialize 时固化到会话中的查询参数白名单键；省略时仅过滤敏感键名。 */
  readonly allowedQueryKeys?: readonly string[]
  /** 会话建立、结束或有调用时通知（界面刷新已连接的客户端）。 */
  readonly onActivity?: () => void
}

export interface McpHttp {
  handle(req: IncomingMessage, res: ServerResponse): void
  /** 推送给所有打开了通知流的会话，例如 notifications/tools/list_changed。 */
  notify(method: string): void
  sessions(): readonly SessionInfo[]
  /** 结束全部会话与通知流（停止服务或换令牌时）。 */
  closeAll(): void
}

interface Ctx {
  readonly options: McpHttpOptions
  readonly table: ReturnType<typeof createSessionTable>
  readonly bodyLimit: number
}

const digest = (value: string): Buffer => createHash('sha256').update(value).digest()

function authorized(req: IncomingMessage, token: string): boolean {
  const header = req.headers.authorization ?? ''
  if (!token || !header.startsWith('Bearer ')) return false
  return timingSafeEqual(digest(header.slice(7).trim()), digest(token))
}

function hostAllowed(req: IncomingMessage, port: number): boolean {
  const host = (req.headers.host ?? '').toLowerCase()
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`
}

interface Reply {
  readonly body?: unknown
  readonly headers?: Record<string, string>
}

function send(res: ServerResponse, status: number, reply: Reply = {}): void {
  const headers = reply.headers ?? {}
  if (reply.body === undefined) {
    res.writeHead(status, headers).end()
    return
  }
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers })
  res.end(JSON.stringify(reply.body))
}

/** 回复一个 JSON-RPC 错误（id 为空），默认为 invalid request。 */
const sendError = (
  res: ServerResponse,
  status: number,
  error: { readonly message: string; readonly code?: number }
): void =>
  send(res, status, {
    body: errorOf(null, error.code ?? RPC_ERRORS.invalidRequest, error.message)
  })

function readBody(req: IncomingMessage, limit: number): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) {
        // 不再接收剩余部分；回复 413 后由 Connection: close 断开
        req.removeAllListeners('data')
        req.pause()
        resolve(null)
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** 取请求所属的会话；缺少或不认识时已经回复了错误，返回 null。 */
function sessionFor(ctx: Ctx, req: IncomingMessage, res: ServerResponse): Session | null {
  const id = req.headers['mcp-session-id']
  if (typeof id !== 'string' || !id) {
    sendError(res, 400, { message: '缺少 Mcp-Session-Id，请先 initialize' })
    return null
  }
  const session = ctx.table.get(id)
  if (!session) sendError(res, 404, { message: '会话不存在或已结束，请重新 initialize' })
  return session ?? null
}

const isInitialize = (incoming: Incoming): boolean =>
  incoming.kind === 'request' && incoming.message.method === 'initialize'

type Http = readonly [IncomingMessage, ServerResponse]

const MAX_QUERY_KEYS = 8
const MAX_QUERY_LEN = 128
const SENSITIVE_KEY_RE = /token|auth|secret|pass|cookie|key/i

function parseSessionQuery(
  rawUrl: string | undefined,
  allowedKeys?: readonly string[]
): Readonly<Record<string, string>> {
  if (!rawUrl) return {}
  const idx = rawUrl.indexOf('?')
  if (idx < 0) return {}
  const allow = allowedKeys ? new Set(allowedKeys) : null
  const out: Record<string, string> = {}
  let count = 0
  for (const [k, v] of new URLSearchParams(rawUrl.slice(idx + 1))) {
    if (count >= MAX_QUERY_KEYS) break
    if (!k || k.length > MAX_QUERY_LEN || v.length > MAX_QUERY_LEN) continue
    if (allow ? !allow.has(k) : SENSITIVE_KEY_RE.test(k)) continue
    if (!(k in out)) {
      out[k] = v
      count += 1
    }
  }
  return out
}

/** 消息所属的会话：initialize 新建并固化查询参数，其余取已有的；不合规时已经回复了错误，返回 null。 */
function sessionOfMessages(ctx: Ctx, incoming: readonly Incoming[], http: Http): Session | null {
  const [req, res] = http
  const init = incoming.some(isInitialize)
  if (incoming.length === 0 || (init && incoming.length > 1)) {
    sendError(res, 400, { message: 'initialize 必须单独发送' })
    return null
  }
  if (!init) return sessionFor(ctx, req, res)
  const created = ctx.table.create(parseSessionQuery(req.url, ctx.options.allowedQueryKeys))
  if (!created) {
    sendError(res, 503, { message: '会话数已达上限，请稍后重试', code: RPC_ERRORS.internal })
    return null
  }
  return created
}

async function replyAll(ctx: Ctx, incoming: readonly Incoming[], session: Session) {
  const replies: RpcResponse[] = []
  for (const item of incoming) {
    if (item.kind === 'request' && item.message.method === 'tools/call') session.calls += 1
    const reply = await ctx.options.server.handle(item, session)
    if (reply) replies.push(reply)
  }
  return replies
}

const MAX_BATCH = 32

function writeSse(res: ServerResponse, chunk: string): boolean {
  if (res.writableEnded || res.destroyed) return false
  try {
    res.write(chunk)
    return true
  } catch {
    return false
  }
}

/** 处理解析后的消息（单条，或早期协议的批量）。 */
async function processMessages(ctx: Ctx, parsed: unknown, http: Http): Promise<void> {
  const batch = Array.isArray(parsed)
  if (batch && parsed.length > MAX_BATCH) {
    return sendError(http[1], 400, {
      message: `批量请求超过上限（最多 ${MAX_BATCH} 条）`,
      code: RPC_ERRORS.invalidRequest
    })
  }
  const incoming = (batch ? parsed : [parsed]).map(classify)
  const session = sessionOfMessages(ctx, incoming, http)
  if (!session) return
  session.lastSeen = Date.now()
  session.inFlight += 1
  let replies: RpcResponse[]
  try {
    replies = await replyAll(ctx, incoming, session)
  } finally {
    session.inFlight = Math.max(0, session.inFlight - 1)
    session.lastSeen = Date.now()
  }
  ctx.options.onActivity?.()
  const headers: Record<string, string> = incoming.some(isInitialize)
    ? { 'Mcp-Session-Id': session.id }
    : {}
  if (replies.length === 0) return send(http[1], 202, { headers })
  send(http[1], 200, { body: batch ? replies : replies[0], headers })
}

async function handlePost(ctx: Ctx, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!(req.headers['content-type'] ?? '').includes('application/json')) {
    return sendError(res, 415, { message: '请求体必须是 application/json' })
  }
  const version = req.headers['mcp-protocol-version']
  if (typeof version === 'string' && !isSupportedVersion(version)) {
    return sendError(res, 400, { message: `不支持的协议版本：${version}` })
  }
  const body = await readBody(req, ctx.bodyLimit)
  if (body === null) {
    res.setHeader('Connection', 'close')
    return sendError(res, 413, { message: '请求体过大' })
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    return sendError(res, 400, { message: '请求体不是有效的 JSON', code: RPC_ERRORS.parse })
  }
  await processMessages(ctx, parsed, [req, res])
}

/** 通知流：只推送服务端通知；连接断开时清理，定时写注释行保持连接。 */
function handleGet(ctx: Ctx, req: IncomingMessage, res: ServerResponse): void {
  if (!(req.headers.accept ?? '').includes('text/event-stream')) {
    return send(res, 406)
  }
  const session = sessionFor(ctx, req, res)
  if (!session) return
  session.stream?.end()
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  })
  writeSse(res, ': connected\n\n')
  session.stream = res
  let cleaned = false
  const cleanup = (): void => {
    if (cleaned) return
    cleaned = true
    clearInterval(timer)
    if (session.stream === res) session.stream = null
    ctx.options.onActivity?.()
  }
  const timer = setInterval(() => {
    if (!writeSse(res, ': keepalive\n\n')) cleanup()
  }, KEEPALIVE_MS)
  timer.unref()
  res.on('close', cleanup)
  res.on('finish', cleanup)
  res.on('error', cleanup)
  ctx.options.onActivity?.()
}

function handleDelete(ctx: Ctx, req: IncomingMessage, res: ServerResponse): void {
  const session = sessionFor(ctx, req, res)
  if (!session) return
  ctx.table.remove(session.id)
  ctx.options.onActivity?.()
  send(res, 200)
}

/** 依次检查路径、Host、来源与令牌，再按方法分派。 */
async function route(ctx: Ctx, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if ((req.url ?? '').split('?')[0] !== MCP_PATH) return send(res, 404)
  if (!hostAllowed(req, ctx.options.port())) return send(res, 403)
  // 浏览器发出的跨源请求一定带 Origin；Agent 的客户端不带
  if (req.headers.origin !== undefined) return send(res, 403)
  if (!authorized(req, ctx.options.token())) {
    return send(res, 401, { headers: { 'WWW-Authenticate': 'Bearer' } })
  }
  if (req.method === 'POST') return handlePost(ctx, req, res)
  if (req.method === 'GET') return handleGet(ctx, req, res)
  if (req.method === 'DELETE') return handleDelete(ctx, req, res)
  send(res, 405, { headers: { Allow: 'GET, POST, DELETE' } })
}

export function createMcpHttp(options: McpHttpOptions): McpHttp {
  const ctx: Ctx = {
    options,
    table: createSessionTable(options.limits?.sessions ?? SESSION_LIMIT),
    bodyLimit: options.limits?.body ?? BODY_LIMIT
  }
  return {
    handle(req, res) {
      route(ctx, req, res).catch(() => {
        if (!res.headersSent)
          sendError(res, 500, { message: '内部错误', code: RPC_ERRORS.internal })
        else res.end()
      })
    },
    notify(method) {
      const frame = `event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', method })}\n\n`
      for (const session of ctx.table.all()) {
        if (session.stream && !writeSse(session.stream, frame)) {
          session.stream.destroy()
          session.stream = null
        }
      }
    },
    sessions: () => ctx.table.all().map(infoOf),
    closeAll: () => ctx.table.clear()
  }
}
