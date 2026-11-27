import type { HttpMethod } from '../endpoints/endpoint'

interface DemoRequest {
  readonly params: Readonly<Record<string, string>>
  readonly query: URLSearchParams
  readonly body: unknown
}

/** 处理函数返回 data 表示成功；需要业务拒绝时返回 reject(...) 的结果。 */
export interface DemoRoute {
  readonly method: HttpMethod
  /** 相对 API 基址的路径模板，`:name` 匹配一个路径段；通常由 endpoints.x.path(':name') 生成。 */
  readonly path: string
  readonly handle: (request: DemoRequest) => unknown
}

const REJECTED = Symbol('rejected')
const RAW = Symbol('raw')

interface Rejection {
  readonly [REJECTED]: true
  readonly status: string
  readonly msg: string
}

interface RawReply {
  readonly [RAW]: true
  readonly body: unknown
  readonly contentType: string
  readonly headers: Readonly<Record<string, string>>
}

export interface DemoResponse {
  readonly body: unknown
  readonly contentType: string
  readonly headers?: Readonly<Record<string, string>>
}

const JSON_TYPE = 'application/json'

export function reject(status: string, msg: string): Rejection {
  return { [REJECTED]: true, status, msg }
}

/** 不套平台包络、原样返回的响应体，例如文件服务的上传结果或 CSV 文件；字符串按文本发送。 */
export function raw(
  body: unknown,
  contentType = JSON_TYPE,
  headers: Readonly<Record<string, string>> = {}
): RawReply {
  return { [RAW]: true, body, contentType, headers }
}

const PASS = Symbol('pass')

/** 交给后面同样匹配的路由处理：多个领域共用一个路径时，按 ID 或查询参数分流。 */
export function pass(): typeof PASS {
  return PASS
}

const isRejection = (value: unknown): value is Rejection =>
  typeof value === 'object' && value !== null && REJECTED in value

const isRaw = (value: unknown): value is RawReply =>
  typeof value === 'object' && value !== null && RAW in value

const segments = (path: string): string[] => path.split('/').filter(Boolean)

function matchPath(template: string, path: string): Record<string, string> | undefined {
  const expected = segments(template)
  const actual = segments(path)
  if (expected.length !== actual.length) return undefined
  const params: Record<string, string> = {}
  for (const [i, part] of expected.entries()) {
    const value = actual[i] ?? ''
    // 模板经 endpoints.x.path(':name') 生成，冒号已被编码为 %3A
    const name = decodeURIComponent(part)
    if (name.startsWith(':')) params[name.slice(1)] = decodeURIComponent(value)
    else if (part !== value) return undefined
  }
  return params
}

function readBody(init: RequestInit): unknown {
  const body = init.body
  if (typeof body === 'string') {
    try {
      return JSON.parse(body) as unknown
    } catch {
      return body
    }
  }
  if (body instanceof FormData) return Object.fromEntries(body.entries())
  return undefined
}

const envelope = (body: unknown): DemoResponse => ({ body, contentType: JSON_TYPE })

/** 返回与平台一致的响应体；未覆盖的接口以业务拒绝返回，不会假装成功。处理函数可以是异步的。 */
export async function routeDemoRequest(
  routes: readonly DemoRoute[],
  url: URL,
  init: RequestInit
): Promise<DemoResponse> {
  const method = (init.method ?? 'GET').toUpperCase()
  for (const route of routes) {
    if (route.method !== method) continue
    const params = matchPath(route.path, url.pathname)
    if (!params) continue
    const result: unknown = await route.handle({
      params,
      query: url.searchParams,
      body: readBody(init)
    })
    if (result === PASS) continue
    if (isRejection(result)) return envelope({ status: result.status, msg: result.msg })
    if (isRaw(result)) {
      return { body: result.body, contentType: result.contentType, headers: result.headers }
    }
    return envelope({ status: 'ok', msg: '', data: result })
  }
  return envelope({
    status: 'demo_unsupported',
    msg: `演示数据未覆盖该接口：${method} ${url.pathname}`
  })
}
