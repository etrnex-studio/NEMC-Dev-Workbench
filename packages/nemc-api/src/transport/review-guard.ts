import type { HttpMethod } from '../endpoints/endpoint'

/**
 * 审核类动作的路径末段（docs/internal/platform/README.md §5），
 * 包括容易漏掉的上架（online、appoint_online）与催审（remind）。
 */
const REVIEW_ACTIONS = new Set([
  'apply_review',
  'cancel_review',
  'self-test-apply',
  'cancel_self_test',
  'self_test',
  'urgent',
  'urgent-admin',
  'exempt_review',
  'apply-exempt-perf-review',
  'online',
  'appoint_online',
  'remind',
  'delete_good',
  'appoint_submit'
])

// 段内编码的 / 与 \ 可能被服务端解码成分隔符，让实际命中的端点与这里看到的不同
const ENCODED_SEPARATOR = /%(2f|5c)/i

/**
 * 最终地址的路径段（已解码）。URL 解析已去掉查询串、片段与 . / .. 段；
 * 段内含编码的路径分隔符、解码后仍是 . 或 ..、或无法解码时返回 null，调用方应拒绝请求。
 */
export function pathSegments(url: URL): string[] | null {
  const segments: string[] = []
  for (const raw of url.pathname.split('/')) {
    if (!raw) continue
    if (ENCODED_SEPARATOR.test(raw)) return null
    let segment: string
    try {
      segment = decodeURIComponent(raw)
    } catch {
      return null
    }
    if (segment === '.' || segment === '..') return null
    segments.push(segment)
  }
  return segments
}

/** 判断请求是否属于 L3 动作：所有 DELETE，以及路径末段为审核/发布/删除动作的非 GET 请求。 */
export function requiresApproval(method: HttpMethod, segments: readonly string[]): boolean {
  if (method === 'GET') return false
  if (method === 'DELETE') return true
  const tail = segments.at(-1) ?? ''
  if (REVIEW_ACTIONS.has(tail)) return true
  // 联机大厅橱窗直接提交发布到客户端
  return tail === 'submit' && segments.at(-2) === 'show-window'
}
