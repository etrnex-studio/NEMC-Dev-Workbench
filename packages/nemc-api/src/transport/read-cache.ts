import { isOk, type Result } from '@workbench/shared'
import type { RequestOptions, Transport } from './transport'

/** 可以缓存的读请求：按路径前缀匹配；volatile 的条目在任何写操作之后清除。 */
interface CacheRule {
  readonly prefix: string
  readonly ttlMs: number
  readonly volatile?: boolean
}

const MINUTE = 60_000
const MAX_ENTRIES = 128

/**
 * 平台常量与配置变化很少，账号信息短暂缓存；组件详情不缓存（保存时要以最新详情为底）。
 * 会话检查使用不带缓存的客户端，users/me 的缓存不影响会话续期。
 */
const READ_CACHE_RULES: readonly CacheRule[] = [
  { prefix: 'items/mc_consts/', ttlMs: 30 * MINUTE },
  { prefix: 'setting/common/', ttlMs: 10 * MINUTE },
  { prefix: 'item-tag/', ttlMs: 10 * MINUTE },
  { prefix: 'items/categories/pe/get_joint_activity', ttlMs: 10 * MINUTE },
  { prefix: 'items/submission-quota', ttlMs: 30_000, volatile: true },
  { prefix: 'users/me', ttlMs: 30_000, volatile: true }
]

interface Entry {
  readonly at: number
  readonly ttlMs: number
  readonly volatile: boolean
  readonly result: Result<unknown>
}

function cacheKey({ path, query }: RequestOptions): string {
  const params = Object.entries(query ?? {})
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${String(v)}`)
  return params.length ? `${path}?${params.join('&')}` : path
}

const copy = (result: Result<unknown>): Result<unknown> =>
  isOk(result) ? { kind: 'ok', value: structuredClone(result.value) } : result

function pruneCacheEntries(entries: Map<string, Entry>, at: number): void {
  if (entries.size <= MAX_ENTRIES) return
  for (const [k, entry] of entries) {
    if (at - entry.at >= entry.ttlMs) entries.delete(k)
  }
  while (entries.size > MAX_ENTRIES) {
    const oldest = entries.keys().next().value
    if (oldest === undefined) break
    entries.delete(oldest)
  }
}

/**
 * 读请求的缓存与合并：同时发出的相同 GET 只请求一次；命中规则的成功结果按 TTL 缓存。
 * 写请求完成后清除 volatile 的条目。返回值是副本，调用方改动不会影响缓存。
 */
export function withReadCache(
  inner: Transport,
  rules: readonly CacheRule[] = READ_CACHE_RULES,
  now: () => number = Date.now
): Transport {
  const entries = new Map<string, Entry>()
  const inflight = new Map<string, { promise: Promise<Result<unknown>>; waiters: number }>()

  function remember(key: string, path: string, result: Result<unknown>): boolean {
    const rule = rules.find((r) => path.startsWith(r.prefix))
    if (!rule || !isOk(result)) return false
    const at = now()
    entries.delete(key)
    entries.set(key, { at, ttlMs: rule.ttlMs, volatile: rule.volatile ?? false, result })
    pruneCacheEntries(entries, at)
    return true
  }

  async function read(request: RequestOptions): Promise<Result<unknown>> {
    const key = cacheKey(request)
    const hit = entries.get(key)
    if (hit && now() - hit.at < hit.ttlMs) {
      entries.delete(key)
      entries.set(key, hit)
      return copy(hit.result)
    }
    if (hit) entries.delete(key)
    // 调用方带独立取消信号时不与其他请求合并，避免互相中止
    if (request.signal) {
      const result = await inner.request(request)
      return remember(key, request.path, result) ? copy(result) : result
    }
    let pending = inflight.get(key)
    if (pending) {
      pending.waiters += 1
      return copy(await pending.promise)
    }
    pending = {
      promise: inner.request(request).finally(() => inflight.delete(key)),
      waiters: 1
    }
    inflight.set(key, pending)
    const result = await pending.promise
    const stored = remember(key, request.path, result)
    // 只有进缓存或被并发合并共享时才克隆，单次未缓存 GET 零开销直接返回
    return stored || pending.waiters > 1 ? copy(result) : result
  }

  return {
    async request(request) {
      if (request.method === 'GET') return read(request)
      const result = await inner.request(request)
      for (const [key, entry] of entries) if (entry.volatile) entries.delete(key)
      return result
    },
    download: (options) => inner.download(options),
    stream: (options) => inner.stream(options)
  }
}
