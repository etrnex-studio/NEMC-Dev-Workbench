/** 读取公开地址的文本（官网文档、发布页接口）：只允许指定前缀下的地址，拒绝重定向，正文有大小上限。 */
import { fail, ok, type Result } from '@workbench/shared'
import { publicSession } from './public-session'
import { readCapped } from './response-body'

interface PublicResponse {
  readonly status: number
  /** 只有 200 时有正文。 */
  readonly text: string
  readonly lastModified: string | null
}

export type PublicFetch = (
  url: string,
  ifModifiedSince?: string | null
) => Promise<Result<PublicResponse>>

/** 文档页与接口响应的默认上限。 */
const DEFAULT_MAX_BYTES = 8 * 1024 * 1024
/** 单次请求（含读完正文）的时限，接口卡住时界面能结束加载并显示失败。 */
const TIMEOUT_MS = 30_000

export function createPublicFetch(
  prefixes: readonly string[],
  options: { readonly maxBytes?: number } = {}
): PublicFetch {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
  const allowed = (url: string) => prefixes.some((p) => url.startsWith(p))
  return async (url, ifModifiedSince) => {
    if (!allowed(url)) {
      return fail('invalid', `不允许的地址：${url}`, { code: 'url_not_allowed', params: { url } })
    }
    const headers: Record<string, string> = ifModifiedSince
      ? { 'If-Modified-Since': ifModifiedSince }
      : {}
    try {
      // Electron 的响应不带最终地址（url 为空），所以直接拒绝重定向
      const res = await publicSession().fetch(url, {
        credentials: 'omit',
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS)
      })
      const body = res.status === 200 ? await readCapped(res, maxBytes) : new Uint8Array()
      if (!body) return fail('invalid', '响应过大', { code: 'response_too_large' })
      return ok({
        status: res.status,
        text: new TextDecoder().decode(body),
        lastModified: res.headers.get('last-modified')
      })
    } catch (error) {
      const reason = String(error)
      return fail('unknown', `网络请求失败：${reason}`, { code: 'network', params: { reason } })
    }
  }
}
