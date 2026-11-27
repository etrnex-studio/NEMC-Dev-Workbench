/** stdio 桥连向本机服务的一端：带令牌与会话头发送消息，读取通知流，结束时删除会话。 */

export type Posted =
  | { readonly kind: 'replies'; readonly replies: readonly unknown[] }
  /** 会话已不存在（服务重启或会话被结束），需要重新 initialize。 */
  | { readonly kind: 'expired' }
  /** 连不上（工作台没有运行或没有开启服务）。 */
  | { readonly kind: 'offline' }
  | { readonly kind: 'unauthorized' }
  | {
      readonly kind: 'failed'
      readonly status: number
      readonly error: { readonly code: number; readonly message: string } | null
    }

export type Connected =
  { readonly kind: 'ok'; readonly result: unknown } | Exclude<Posted, { kind: 'replies' }>

export interface Upstream {
  /** 用客户端的 initialize 参数建立会话，并替客户端发出 notifications/initialized。 */
  connect(params: unknown): Promise<Connected>
  post(message: unknown): Promise<Posted>
  /** 读取通知流直到断开，每条服务端消息交给 onMessage；返回是否打开过通知流。 */
  listen(onMessage: (message: unknown) => void, signal: AbortSignal): Promise<boolean>
  /** 结束会话（DELETE），最多等 2 秒。 */
  close(): Promise<void>
}

interface UpstreamOptions {
  readonly url: string
  readonly token: string
  readonly fetch: typeof fetch
}

const CLOSE_TIMEOUT_MS = 2000

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function rpcError(body: unknown): { code: number; message: string } | null {
  const error = isRecord(body) ? body['error'] : null
  if (!isRecord(error)) return null
  const code = typeof error['code'] === 'number' ? error['code'] : -32603
  return { code, message: String(error['message'] ?? '') }
}

/** 一段 SSE 文本中完整的事件（以空行结束），返回各事件的 data 与剩下的半段。 */
function sseEvents(text: string): { data: string[]; rest: string } {
  const blocks = text.split(/\r?\n\r?\n/)
  const rest = blocks.pop() ?? ''
  const data = blocks
    .map((block) =>
      block
        .split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n')
    )
    .filter(Boolean)
  return { data, rest }
}

/** 通知流里无法解析的事件直接丢弃，不影响后面的事件。 */
function deliver(data: string, onMessage: (message: unknown) => void): void {
  let message: unknown
  try {
    message = JSON.parse(data)
  } catch {
    return
  }
  onMessage(message)
}

async function postedOf(res: Response): Promise<Posted> {
  if (res.status === 202) return { kind: 'replies', replies: [] }
  if (res.status === 404) return { kind: 'expired' }
  if (res.status === 401) return { kind: 'unauthorized' }
  const body: unknown = await res.json().catch(() => null)
  if (res.status !== 200) return { kind: 'failed', status: res.status, error: rpcError(body) }
  return { kind: 'replies', replies: Array.isArray(body) ? body : [body] }
}

/** 一条到服务的连接：会话与协商好的协议版本，之后的请求都带上。 */
interface Link {
  readonly options: UpstreamOptions
  session: string
  version: string
}

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json, text/event-stream'
}

const headersOf = (link: Link, extra: Record<string, string> = {}): Record<string, string> => ({
  Authorization: `Bearer ${link.options.token}`,
  ...(link.session ? { 'Mcp-Session-Id': link.session } : {}),
  ...(link.version ? { 'MCP-Protocol-Version': link.version } : {}),
  ...extra
})

/** 发一条消息；连不上时为 null。 */
const send = (link: Link, message: unknown): Promise<Response | null> =>
  link.options
    .fetch(link.options.url, {
      method: 'POST',
      headers: headersOf(link, JSON_HEADERS),
      body: JSON.stringify(message)
    })
    .catch(() => null)

async function post(link: Link, message: unknown): Promise<Posted> {
  const res = await send(link, message)
  return res ? postedOf(res).catch((): Posted => ({ kind: 'offline' })) : { kind: 'offline' }
}

async function connect(link: Link, params: unknown): Promise<Connected> {
  link.session = ''
  link.version = ''
  const res = await send(link, {
    jsonrpc: '2.0',
    id: 'nemc-bridge-init',
    method: 'initialize',
    params
  })
  if (!res) return { kind: 'offline' }
  const posted = await postedOf(res)
  if (posted.kind !== 'replies') return posted
  const reply = posted.replies[0]
  if (!isRecord(reply) || !isRecord(reply['result'])) {
    return { kind: 'failed', status: res.status, error: rpcError(reply) }
  }
  link.session = res.headers.get('mcp-session-id') ?? ''
  link.version = String(reply['result']['protocolVersion'] ?? '')
  await post(link, { jsonrpc: '2.0', method: 'notifications/initialized' })
  return { kind: 'ok', result: reply['result'] }
}

async function listen(
  link: Link,
  onMessage: (message: unknown) => void,
  signal: AbortSignal
): Promise<boolean> {
  const res = await link.options
    .fetch(link.options.url, { headers: headersOf(link, { Accept: 'text/event-stream' }), signal })
    .catch(() => null)
  const reader = res?.ok ? res.body?.getReader() : undefined
  if (!reader) return false
  const decoder = new TextDecoder()
  let buffer = ''
  for (let chunk = await reader.read().catch(() => null); chunk && !chunk.done;) {
    const parsed = sseEvents(buffer + decoder.decode(chunk.value, { stream: true }))
    buffer = parsed.rest
    for (const data of parsed.data) deliver(data, onMessage)
    chunk = await reader.read().catch(() => null)
  }
  return true
}

async function close(link: Link): Promise<void> {
  if (!link.session) return
  const signal = AbortSignal.timeout(CLOSE_TIMEOUT_MS)
  await link.options
    .fetch(link.options.url, { method: 'DELETE', headers: headersOf(link), signal })
    .catch(() => null)
  link.session = ''
}

export function createUpstream(options: UpstreamOptions): Upstream {
  const link: Link = { options, session: '', version: '' }
  return {
    connect: (params) => connect(link, params),
    post: (message) => post(link, message),
    listen: (onMessage, signal) => listen(link, onMessage, signal),
    close: () => close(link)
  }
}
