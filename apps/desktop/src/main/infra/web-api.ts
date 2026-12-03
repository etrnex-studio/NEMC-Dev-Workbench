import { session } from 'electron'
import { readCapped } from './response-body'

interface WebApiRequest {
  readonly method?: 'GET' | 'POST'
  readonly headers?: Readonly<Record<string, string>>
  readonly body?: string
}

export interface WebApiResponse {
  readonly status: number
  readonly text: string
  /** 小写的响应头名称。 */
  readonly headers: Readonly<Record<string, string>>
}

export type WebApi = (url: string, request?: WebApiRequest) => Promise<WebApiResponse>

const TIMEOUT_MS = 20_000
/** 接口响应的上限（GitHub 的 JSON 响应远小于它）。 */
const MAX_BYTES = 4 * 1024 * 1024

/**
 * 外部 JSON 接口的请求（目前只有 GitHub）：只允许登记的地址前缀，使用独立的内存分区，
 * 不带 Cookie，不跟随重定向。开发者平台与官网文档不走这里。
 */
export function createWebApi(prefixes: readonly string[]): WebApi {
  const allowed = (url: string) => prefixes.some((p) => url.startsWith(p))
  return async (url, request = {}) => {
    if (!allowed(url)) throw new Error(`不允许的地址：${url}`)
    const ses = session.fromPartition('nw-web-api', { cache: false })
    const res = await ses.fetch(url, {
      method: request.method ?? 'GET',
      headers: { ...request.headers },
      body: request.body,
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })
    const headers: Record<string, string> = {}
    res.headers.forEach((value, name) => (headers[name.toLowerCase()] = value))
    const body = await readCapped(res, MAX_BYTES)
    if (!body) throw new Error(`响应过大：${url}`)
    return { status: res.status, text: new TextDecoder().decode(body), headers }
  }
}
