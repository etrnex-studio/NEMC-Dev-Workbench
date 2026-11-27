import { fail, ok, type Result } from '@workbench/shared'

/**
 * 解析业务包络 {status, msg, data}。
 *
 * 前端以 status === "ok" 判定成功（证据 B，docs/internal/platform/README.md §3）；
 * HTTP 200 也可能是业务失败，因此除 ok 与 no_login 外一律视为业务拒绝。
 */
export function interpretEnvelope(body: unknown, traceId?: string): Result<unknown> {
  const extra = traceId ? { traceId } : {}
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return fail('unknown', '响应不是预期的 JSON 对象', extra)
  }
  const { status, msg, data, errors, error_text: errorText } = body as Record<string, unknown>
  const message = typeof msg === 'string' && msg ? msg : undefined
  if (status === 'ok') return ok(data)
  if (status === 'no_login') return fail('unauthenticated', message ?? '未登录或会话已失效', extra)
  const detail = fieldDetail(errors, errorText)
  const text = message ?? `平台返回状态 ${String(status)}`
  return fail('rejected', detail ? `${text}（${detail}）` : text, {
    code: String(status),
    ...extra
  })
}

/**
 * 参数错误时平台在 errors 中按字段给出原因（网页端取第一项显示），
 * 或在 error_text 中给出出错的字段名；只取第一项，便于定位。
 */
function fieldDetail(errors: unknown, errorText: unknown): string | null {
  if (errors && typeof errors === 'object' && !Array.isArray(errors)) {
    const [field, reason] = Object.entries(errors as Record<string, unknown>)[0] ?? []
    if (field) {
      const why = Array.isArray(reason)
        ? reason.join('；')
        : typeof reason === 'string'
          ? reason
          : JSON.stringify(reason)
      return `字段 ${field}：${why}`
    }
  }
  return typeof errorText === 'string' && errorText ? `字段 ${errorText}` : null
}
