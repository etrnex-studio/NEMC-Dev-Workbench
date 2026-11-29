/**
 * stdio ↔ 本机 Streamable HTTP 的桥：Agent 按行发来的 JSON-RPC 转发给工作台，回复与通知按行写回。
 * 工作台没有运行时由桥代为回复，并定时重连；连上后通知客户端工具列表已变化。
 */
import { createUpstream, type Connected, type Posted, type Upstream } from './bridge-upstream'
import {
  classify,
  errorOf,
  negotiate,
  resultOf,
  RPC_ERRORS,
  type Incoming,
  type RpcRequest
} from './protocol'

/** 以 stdio 桥启动的命令行开关、服务地址参数（--mcp-url=<地址>）与令牌的环境变量。 */
export const BRIDGE_FLAG = '--mcp-stdio'
export const BRIDGE_URL_FLAG = '--mcp-url'
export const BRIDGE_TOKEN_ENV = 'NEMC_MCP_TOKEN'

export interface StdioBridgeOptions {
  readonly url: string
  readonly token: string
  /** 客户端写来的行（标准输入）。 */
  readonly lines: AsyncIterable<string>
  /** 写一行给客户端（标准输出），不含换行符。 */
  readonly write: (line: string) => void
  /** 诊断信息（标准错误）。 */
  readonly log: (text: string) => void
  /** 工作台没有运行时，桥自己回复 initialize 用的服务信息与使用说明。 */
  readonly fallback: {
    readonly info: Readonly<Record<string, string>>
    readonly instructions: string
  }
  readonly retryMs?: number
  readonly fetch?: typeof fetch
}

type State = 'idle' | 'online' | 'offline' | 'unauthorized' | 'closed'

interface Ctx {
  readonly options: StdioBridgeOptions
  readonly upstream: Upstream
  state: State
  /** 客户端的 initialize：重连时用同样的参数。 */
  init: RpcRequest | null
  stream: AbortController | null
  retry: ReturnType<typeof setTimeout> | null
  reconnecting: Promise<boolean> | null
}

const OFFLINE =
  'NEMC Workbench 没有运行，或没有开启 MCP 服务。请用户打开工作台并在“工具 › MCP 服务”中启用；连上后工具会自动出现。'
const UNAUTHORIZED =
  '访问令牌无效（可能已经更换）。请用户在工作台的“工具 › MCP 服务”页重新写入这个 Agent 的配置。'
const OFFLINE_CODE = -32000
const AUTH_CODE = -32001
const RETRY_MS = 3000

const send = (ctx: Ctx, message: unknown): void => ctx.options.write(JSON.stringify(message))
/** 状态会在等待期间被改掉（客户端关闭），读取时不能沿用之前的判断。 */
const closed = (ctx: Ctx): boolean => ctx.state === 'closed'

function localInitialize(ctx: Ctx, request: RpcRequest): unknown {
  return {
    protocolVersion: negotiate(request.params['protocolVersion']),
    capabilities: { tools: { listChanged: true } },
    serverInfo: ctx.options.fallback.info,
    instructions: ctx.options.fallback.instructions
  }
}

/** 连不上或令牌无效时，替工作台回复请求：工具列表为空，调用工具得到说明。 */
function standIn(ctx: Ctx, incoming: Incoming): void {
  if (incoming.kind !== 'request') return
  const { id, method } = incoming.message
  if (ctx.state === 'unauthorized') return send(ctx, errorOf(id, AUTH_CODE, UNAUTHORIZED))
  if (method === 'ping') return send(ctx, resultOf(id, {}))
  if (method === 'tools/list') return send(ctx, resultOf(id, { tools: [] }))
  if (method === 'tools/call') {
    return send(ctx, resultOf(id, { content: [{ type: 'text', text: OFFLINE }], isError: true }))
  }
  send(ctx, errorOf(id, OFFLINE_CODE, OFFLINE))
}

function goOnline(ctx: Ctx): void {
  ctx.state = 'online'
  if (ctx.retry) clearTimeout(ctx.retry)
  ctx.retry = null
  ctx.stream?.abort()
  const controller = new AbortController()
  ctx.stream = controller
  void ctx.upstream
    .listen((message) => send(ctx, message), controller.signal)
    .then((opened) => {
      // 通知流断开而不是桥自己关掉的：多半是工作台关了，转为离线并重连
      if (opened && ctx.stream === controller && ctx.state === 'online') goOffline(ctx)
    })
}

function goOffline(ctx: Ctx): void {
  if (ctx.state === 'closed' || ctx.state === 'unauthorized') return
  ctx.state = 'offline'
  ctx.stream?.abort()
  ctx.stream = null
  if (!ctx.retry && ctx.init) {
    ctx.retry = setTimeout(() => void reconnect(ctx), ctx.options.retryMs ?? RETRY_MS)
  }
}

/** 按连接结果切换状态，返回是否已连上。 */
function applyConnected(ctx: Ctx, result: Connected): boolean {
  if (result.kind === 'ok') {
    goOnline(ctx)
    return true
  }
  if (result.kind === 'unauthorized') {
    ctx.state = 'unauthorized'
    ctx.options.log('访问令牌无效，停止重连')
    return false
  }
  goOffline(ctx)
  return false
}

async function reconnect(ctx: Ctx): Promise<void> {
  ctx.retry = null
  if (!ctx.init || closed(ctx)) return
  const result = await ctx.upstream.connect(ctx.init.params)
  if (closed(ctx)) return
  if (applyConnected(ctx, result)) {
    ctx.options.log('已连上工作台')
    send(ctx, { jsonrpc: '2.0', method: 'notifications/tools/list_changed' })
  }
}

async function initialize(ctx: Ctx, request: RpcRequest): Promise<void> {
  ctx.init = request
  const result = await ctx.upstream.connect(request.params)
  if (closed(ctx)) return
  if (result.kind === 'ok') {
    goOnline(ctx)
    return send(ctx, resultOf(request.id, result.result))
  }
  if (result.kind === 'unauthorized') {
    ctx.state = 'unauthorized'
    return send(ctx, errorOf(request.id, AUTH_CODE, UNAUTHORIZED))
  }
  send(ctx, resultOf(request.id, localInitialize(ctx, request)))
  ctx.options.log('工作台没有运行，先代为回复，之后定时重连')
  goOffline(ctx)
}

/** 合并并发重连，避免工作台重启时多条并发请求互相覆盖 sessionId。 */
function ensureReconnected(ctx: Ctx): Promise<boolean> {
  if (!ctx.init) return Promise.resolve(false)
  if (ctx.reconnecting) return ctx.reconnecting
  const init = ctx.init
  ctx.reconnecting = ctx.upstream
    .connect(init.params)
    .then((res) => !closed(ctx) && applyConnected(ctx, res))
    .finally(() => {
      ctx.reconnecting = null
    })
  return ctx.reconnecting
}

/** 会话过期（工作台重启过）时用原来的参数重新连接，再发一次。 */
async function resend(ctx: Ctx, raw: unknown): Promise<Posted> {
  if (!(await ensureReconnected(ctx)) || closed(ctx)) return { kind: 'offline' }
  return ctx.upstream.post(raw)
}

function deliver(ctx: Ctx, posted: Posted, incoming: Incoming): void {
  if (posted.kind === 'replies') {
    for (const reply of posted.replies) send(ctx, reply)
    return
  }
  if (posted.kind === 'failed') {
    if (incoming.kind !== 'request') return
    const message = posted.error?.message || `工作台返回 HTTP ${posted.status}`
    return send(
      ctx,
      errorOf(incoming.message.id, posted.error?.code ?? RPC_ERRORS.internal, message)
    )
  }
  if (posted.kind === 'unauthorized') ctx.state = 'unauthorized'
  else goOffline(ctx)
  standIn(ctx, incoming)
}

async function forward(ctx: Ctx, raw: unknown, incoming: Incoming): Promise<void> {
  // 连接时已经替客户端发出 initialized
  if (incoming.kind === 'notification' && incoming.message.method === 'notifications/initialized') {
    return
  }
  if (ctx.state !== 'online') return standIn(ctx, incoming)
  let posted = await ctx.upstream.post(raw)
  if (closed(ctx)) return
  if (posted.kind === 'expired') posted = await resend(ctx, raw)
  if (closed(ctx)) return
  deliver(ctx, posted, incoming)
}

/** 解析一行；不是有效消息时已经回复了错误，返回 null。 */
function parseLine(ctx: Ctx, line: string): { raw: unknown; incoming: Incoming } | null {
  let raw: unknown
  try {
    raw = JSON.parse(line)
  } catch {
    send(ctx, errorOf(null, RPC_ERRORS.parse, '不是有效的 JSON'))
    return null
  }
  const incoming = classify(raw)
  if (incoming.kind !== 'invalid') return { raw, incoming }
  send(ctx, errorOf(incoming.id, RPC_ERRORS.invalidRequest, '不是有效的 JSON-RPC 消息'))
  return null
}

/** 运行到客户端关闭标准输入为止；结束时删除会话。 */
export async function runStdioBridge(options: StdioBridgeOptions): Promise<void> {
  const ctx: Ctx = {
    options,
    upstream: createUpstream({
      url: options.url,
      token: options.token,
      fetch: options.fetch ?? fetch
    }),
    state: 'idle',
    init: null,
    stream: null,
    retry: null,
    reconnecting: null
  }
  const failed = (error: unknown) => options.log(`处理消息失败：${String(error)}`)
  // initialize 处理完之前，后面的消息先等着；其余消息并行转发（工具调用等确认时仍能回复 ping）
  let ready: Promise<void> = Promise.resolve()
  for await (const line of options.lines) {
    const parsed = line.trim() ? parseLine(ctx, line) : null
    if (!parsed) continue
    const { raw, incoming } = parsed
    if (incoming.kind === 'request' && incoming.message.method === 'initialize') {
      const request = incoming.message
      ready = ready.then(() => initialize(ctx, request)).catch(failed)
    } else {
      void ready.then(() => forward(ctx, raw, incoming)).catch(failed)
    }
  }
  ctx.state = 'closed'
  if (ctx.retry) clearTimeout(ctx.retry)
  ctx.stream?.abort()
  await ctx.upstream.close()
}
