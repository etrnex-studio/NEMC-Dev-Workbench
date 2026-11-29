import { fail, isOk, ok, type Failure, type Result } from '@workbench/shared'
import type { ApprovalRegistry, ApprovalTarget, ReviewApproval } from '../approval/approval'
import type { HttpMethod } from '../endpoints/endpoint'
import { interpretEnvelope } from './envelope'
import { pathSegments, requiresApproval } from './review-guard'

/** 与 WHATWG fetch 兼容的最小签名；桌面端注入持久会话分区的 session.fetch。 */
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>

export interface TransportOptions {
  fetch: FetchLike
  /** 业务 API 基址，例如 https://mc-launcher.webapp.163.com/ */
  baseUrl: string
  approvals: ApprovalRegistry
  /** 整体超时，默认与网页端一致约 100 秒（docs/internal/platform/README.md §3）。 */
  timeoutMs?: number
}

export interface RequestOptions {
  method: HttpMethod
  /** 相对基址的路径；绝对地址一律拒绝，防止把会话发往其他域名。 */
  path: string
  query?: Readonly<Record<string, string | number | boolean | undefined>>
  body?: unknown
  approval?: { token: ReviewApproval; target: ApprovalTarget }
  /** 可选外部取消信号；与整体超时合并，先触发者中止请求。 */
  signal?: AbortSignal
}

export interface DownloadedFile {
  readonly bytes: Uint8Array
  readonly contentType: string
  /** 来自 Content-Disposition；没有时为空字符串。 */
  readonly fileName: string
}

export interface Transport {
  request(options: RequestOptions): Promise<Result<unknown>>
  /** GET 一个文件；平台以 JSON 包络拒绝时按 request 的规则返回失败。 */
  download(options: Pick<RequestOptions, 'path' | 'query'>): Promise<Result<DownloadedFile>>
  /**
   * GET 一个可能很大的文件，返回尚未读取的响应供调用方以流写入；拒绝规则与 download 相同。
   * signal 由调用方给出（例如更长的超时），没有时使用整体超时。
   */
  stream(options: { path: string; signal?: AbortSignal }): Promise<Result<Response>>
}

const ABSOLUTE = /^([a-z][a-z\d+.-]*:)?\/\//i
const TRACE_HEADERS = ['ntes-trace-id', 'x-trace-id', 'trace-id']

/** 相对基址解析出的最终地址；不在基址之下（绝对地址、其他协议、.. 越界）时为 null。 */
function resolveUrl(baseUrl: string, path: string, query: RequestOptions['query']): URL | null {
  if (ABSOLUTE.test(path)) return null
  let url: URL
  try {
    url = new URL(path.replace(/^\/+/, ''), baseUrl)
  } catch {
    return null
  }
  const base = new URL(baseUrl)
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return null
  // 片段不会发给服务端，去掉后请求地址与门禁判断的地址一致
  url.hash = ''
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }
  return url
}

interface Target {
  readonly url: URL
  readonly segments: readonly string[]
}

/** 审核门禁与请求都按同一个最终地址判断，查询串、片段、.. 与编码的斜杠无法改变命中的端点。 */
function resolveTarget(
  baseUrl: string,
  path: string,
  query: RequestOptions['query']
): Result<Target> {
  const url = resolveUrl(baseUrl, path, query)
  if (!url) return fail('invalid', '只允许请求业务 API 基址下的相对路径')
  const segments = pathSegments(url)
  if (!segments) {
    return fail('invalid', '请求路径含有编码的分隔符或点段，请求未发出', { code: 'unsafe_path' })
  }
  return ok({ url, segments })
}

const KNOWN_CHANNELS = new Set(['pe', 'pc', 'pe_persona'])

// 少数动作的组件 ID / 渠道不在路径里，而在请求体中（例如单次性能免审）
function bodyField(body: unknown, key: string): string {
  if (typeof body !== 'object' || body === null || !(key in body)) return ''
  const value = (body as Record<string, unknown>)[key]
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function channelMatches(channel: string, segments: readonly string[], body: unknown): boolean {
  const inBody = bodyField(body, 'category')
  if (inBody) return inBody === channel
  const inPath = segments.find((seg) => KNOWN_CHANNELS.has(seg))
  return inPath ? inPath === channel : true
}

/** 审核类路径必须带凭证，且凭证的渠道、组件 ID 与动作要与请求一致。 */
function approvalAccepted(
  options: RequestOptions,
  segments: readonly string[],
  registry: ApprovalRegistry
): boolean {
  const { approval, method } = options
  if (!approval) return false
  const actionMatches = method === 'DELETE' || segments.at(-1) === approval.target.action
  const { itemId, channel } = approval.target
  const itemMatches = segments.includes(itemId) || bodyField(options.body, 'item_id') === itemId
  return (
    actionMatches &&
    itemMatches &&
    channelMatches(channel, segments, options.body) &&
    registry.consume(approval.token, approval.target)
  )
}

async function parseResponse(response: Response): Promise<Result<unknown>> {
  const traceId = TRACE_HEADERS.map((h) => response.headers.get(h)).find(Boolean) ?? undefined
  const extra = traceId ? { traceId } : {}
  if (response.status >= 500)
    return fail('unknown', `平台服务异常（HTTP ${response.status}）`, extra)
  if (response.status >= 400) {
    return fail('rejected', `请求被拒绝（HTTP ${response.status}）`, {
      code: `HTTP_${response.status}`,
      ...extra
    })
  }
  try {
    return interpretEnvelope(JSON.parse(await response.text()), traceId)
  } catch {
    return fail('unknown', '响应无法解析', extra)
  }
}

function fileName(disposition: string | null): string {
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition ?? '')
  if (!match?.[1]) return ''
  try {
    return decodeURIComponent(match[1])
  } catch {
    return match[1]
  }
}

/** 不是文件的响应（HTTP 错误或 JSON 包络）对应的失败；是文件时为 null。 */
async function notFile(response: Response): Promise<Failure | null> {
  const contentType = response.headers.get('content-type') ?? ''
  if (response.status < 400 && !contentType.includes('application/json')) return null
  const parsed = await parseResponse(response)
  return isOk(parsed) ? fail('unknown', '返回的不是文件') : parsed
}

async function parseDownload(response: Response): Promise<Result<DownloadedFile>> {
  const failure = await notFile(response)
  if (failure) return failure
  const bytes = new Uint8Array(await response.arrayBuffer())
  const contentType = response.headers.get('content-type') ?? ''
  return ok({ bytes, contentType, fileName: fileName(response.headers.get('content-disposition')) })
}

const failNetwork = (error: unknown): Failure => {
  const timedOut = error instanceof DOMException && error.name === 'TimeoutError'
  return fail('unknown', timedOut ? '请求超时，结果未知' : '网络异常，结果未知')
}

const requestSignal = (timeoutMs: number, signal?: AbortSignal): AbortSignal =>
  signal
    ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs)

export function createTransport(options: TransportOptions): Transport {
  const timeoutMs = options.timeoutMs ?? 100_000
  return {
    async request(request) {
      const target = resolveTarget(options.baseUrl, request.path, request.query)
      if (!isOk(target)) return target
      const { url, segments } = target.value
      if (
        requiresApproval(request.method, segments) &&
        !approvalAccepted(request, segments, options.approvals)
      ) {
        return fail('invalid', '审核类操作缺少有效的审批凭证，请求未发出')
      }
      const hasBody = request.body !== undefined
      try {
        const response = await options.fetch(url.toString(), {
          method: request.method,
          headers: hasBody
            ? { Accept: 'application/json', 'Content-Type': 'application/json' }
            : { Accept: 'application/json' },
          body: hasBody ? JSON.stringify(request.body) : undefined,
          signal: requestSignal(timeoutMs, request.signal)
        })
        return await parseResponse(response)
      } catch (error) {
        return failNetwork(error)
      }
    },
    ...fileMethods(options, timeoutMs)
  }
}

function fileMethods(options: TransportOptions, timeoutMs: number) {
  const get = (url: URL, signal?: AbortSignal) =>
    options.fetch(url.toString(), {
      method: 'GET',
      signal: signal ?? AbortSignal.timeout(timeoutMs)
    })
  return {
    async download({ path, query }: Pick<RequestOptions, 'path' | 'query'>) {
      const target = resolveTarget(options.baseUrl, path, query)
      if (!isOk(target)) return target
      try {
        return await parseDownload(await get(target.value.url))
      } catch (error) {
        return failNetwork(error)
      }
    },
    async stream({ path, signal }: { path: string; signal?: AbortSignal }) {
      const target = resolveTarget(options.baseUrl, path, undefined)
      if (!isOk(target)) return target
      try {
        const response = await get(target.value.url, signal)
        return (await notFile(response)) ?? ok(response)
      } catch (error) {
        return failNetwork(error)
      }
    }
  } satisfies Pick<Transport, 'download' | 'stream'>
}
