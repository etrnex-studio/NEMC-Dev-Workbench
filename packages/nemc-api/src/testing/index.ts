/**
 * 测试辅助：mock 传输。只供 *.test.ts 使用，生产代码禁止引用（由依赖规则检查）。
 */
import type { FetchLike } from '../transport/transport'

export interface RecordedCall {
  url: URL
  init: RequestInit
}

export interface MockFetch {
  fetch: FetchLike
  calls: RecordedCall[]
}

export function createMockFetch(
  respond: (url: URL, init: RequestInit) => Response | Promise<Response>
): MockFetch {
  const calls: RecordedCall[] = []
  return {
    calls,
    fetch: async (url, init) => {
      const parsed = new URL(url)
      calls.push({ url: parsed, init })
      return respond(parsed, init)
    }
  }
}

export function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    ...init
  })
}
