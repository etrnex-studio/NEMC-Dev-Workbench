/** 开发包远程通道元数据管理器：ETag 缓存、304 节流写盘、限流保护与 latest.json 降级。 */
import { fail, isOk, mapOk, ok, type Result } from '@workbench/shared'
import type { DevPackChannelsView, DevPackTrack } from '../../../shared/dto/devpacks'
import type { DevPacksCdnClient } from '../../infra/devpacks-cdn'
import type { JsonStore } from '../../infra/json-store'
import type { Logger } from '../../infra/logger'
import {
  channelsFingerprint,
  devPacksChannelsCacheSchema,
  isAllowedDevpackCdnUrl,
  parseChannelsJson,
  parseLatestJson,
  toChannelsView,
  type CachedChannelVersion,
  type DevPacksChannelsCache
} from './devpacks.channels-parse'

export { devPacksChannelsCacheSchema, isAllowedDevpackCdnUrl }
export type { CachedChannelVersion, DevPacksChannelsCache }

const CACHE_FRESH_MS = 6 * 60 * 60 * 1000
/** 304 未变化时最多每小时落盘刷新一次 fetchedAt，避免每 10 分钟重复写磁盘。 */
const DISK_TOUCH_INTERVAL_MS = 60 * 60 * 1000

const isRateLimitReason = (reason: string): boolean => /\b(?:403|429)\b|rate limit/i.test(reason)

export interface ChannelsManagerDeps {
  readonly cdn: Pick<DevPacksCdnClient, 'fetchChannels' | 'fetchLatest'>
  readonly store: JsonStore<DevPacksChannelsCache | null>
  readonly logger: Logger
  readonly now?: () => number
}

interface ChannelsRefreshMeta {
  readonly view: DevPackChannelsView
  /** 通道内容或离线/新鲜状态是否相对刷新前发生了变化（稳态 304 为 false）。 */
  readonly changed: boolean
  /** 本次请求是否触发了远端限流（HTTP 403/429）。 */
  readonly rateLimited: boolean
}

export interface ChannelsManager {
  getCached(): Promise<DevPackChannelsView | null>
  refresh(): Promise<Result<DevPackChannelsView>>
  refreshWithMeta(): Promise<Result<ChannelsRefreshMeta>>
  findVersion(version: string, track: DevPackTrack): Promise<CachedChannelVersion | null>
}

interface ChannelsCtx {
  readonly deps: ChannelsManagerDeps
  readonly now: () => number
  cached: DevPacksChannelsCache | null | undefined
  inflight: Promise<Result<ChannelsRefreshMeta>> | null
  lastFetchFailed: boolean
  lastDiskWriteAt: number
}

interface RefreshSnapshot {
  readonly wasStale: boolean
  readonly prevFingerprint: string
}

async function ensureLoaded(ctx: ChannelsCtx): Promise<DevPacksChannelsCache | null> {
  if (ctx.cached === undefined) {
    ctx.cached = await ctx.deps.store.read()
    if (ctx.cached) ctx.lastDiskWriteAt = ctx.cached.fetchedAt
  }
  return ctx.cached
}

const isCurrentlyStale = (ctx: ChannelsCtx, cache: DevPacksChannelsCache | null): boolean =>
  cache !== null && (ctx.lastFetchFailed || ctx.now() - cache.fetchedAt > CACHE_FRESH_MS)

async function saveCache(
  ctx: ChannelsCtx,
  next: DevPacksChannelsCache,
  snap: RefreshSnapshot
): Promise<ChannelsRefreshMeta> {
  ctx.cached = next
  ctx.lastFetchFailed = false
  ctx.lastDiskWriteAt = next.fetchedAt
  await ctx.deps.store.write(next)
  const changed = snap.wasStale || snap.prevFingerprint !== channelsFingerprint(next)
  return { view: toChannelsView(next, false), changed, rateLimited: false }
}

function failOrStale(
  ctx: ChannelsCtx,
  info: { readonly reason: string; readonly wasStale: boolean; readonly rateLimited: boolean }
): Result<ChannelsRefreshMeta> {
  ctx.lastFetchFailed = true
  ctx.deps.logger.warn('devpacks', `获取开发包通道清单失败：${info.reason}`)
  if (ctx.cached) {
    return ok({
      view: toChannelsView(ctx.cached, true),
      changed: !info.wasStale,
      rateLimited: info.rateLimited
    })
  }
  return fail('unknown', `无法获取开发包通道清单：${info.reason}`, {
    code: 'devpack_channels_unavailable',
    params: { reason: info.reason }
  })
}

async function tryFallbackLatest(
  ctx: ChannelsCtx,
  reason: string,
  snap: RefreshSnapshot
): Promise<Result<ChannelsRefreshMeta>> {
  const lt = await ctx.deps.cdn.fetchLatest()
  if (isOk(lt)) {
    const parsed = parseLatestJson(lt.value.text, ctx.now())
    if (parsed) return ok(await saveCache(ctx, parsed, snap))
    reason = '降级清单格式无效'
  } else {
    reason = lt.message
  }
  return failOrStale(ctx, {
    reason,
    wasStale: snap.wasStale,
    rateLimited: isRateLimitReason(reason)
  })
}

async function handleNotModified(
  ctx: ChannelsCtx,
  existing: DevPacksChannelsCache,
  input: { readonly nextEtag: string | null; readonly wasStale: boolean }
): Promise<Result<ChannelsRefreshMeta>> {
  const now = ctx.now()
  const etag = input.nextEtag ?? existing.etag
  const updated: DevPacksChannelsCache = { ...existing, fetchedAt: now, etag }
  ctx.cached = updated
  ctx.lastFetchFailed = false
  if (etag !== existing.etag || now - ctx.lastDiskWriteAt >= DISK_TOUCH_INTERVAL_MS) {
    ctx.lastDiskWriteAt = now
    await ctx.deps.store.write(updated)
  }
  return ok({ view: toChannelsView(updated, false), changed: input.wasStale, rateLimited: false })
}

async function runChannelsRefresh(ctx: ChannelsCtx): Promise<Result<ChannelsRefreshMeta>> {
  const existing = await ensureLoaded(ctx)
  const snap: RefreshSnapshot = {
    wasStale: isCurrentlyStale(ctx, existing),
    prevFingerprint: channelsFingerprint(existing)
  }
  const ch = await ctx.deps.cdn.fetchChannels(existing?.etag ?? null)
  if (!isOk(ch)) {
    // 命中 GitHub 限流时不再打同一主机的 latest.json，直接进入退避
    if (isRateLimitReason(ch.message)) {
      return failOrStale(ctx, { reason: ch.message, wasStale: snap.wasStale, rateLimited: true })
    }
    ctx.deps.logger.warn('devpacks', `channels.json 请求失败，回退查询 latest.json：${ch.message}`)
    return tryFallbackLatest(ctx, ch.message, snap)
  }
  if (ch.value.status === 304 && existing) {
    return handleNotModified(ctx, existing, { nextEtag: ch.value.etag, wasStale: snap.wasStale })
  }
  if (ch.value.status === 200) {
    const parsed = parseChannelsJson(ch.value.text, ch.value.etag, ctx.now())
    if (parsed) return ok(await saveCache(ctx, parsed, snap))
    ctx.deps.logger.warn('devpacks', 'channels.json 格式无效，回退查询 latest.json')
  }
  return tryFallbackLatest(ctx, 'channels.json 无效', snap)
}

export function createChannelsManager(deps: ChannelsManagerDeps): ChannelsManager {
  const ctx: ChannelsCtx = {
    deps,
    now: deps.now ?? Date.now,
    cached: undefined,
    inflight: null,
    lastFetchFailed: false,
    lastDiskWriteAt: 0
  }

  const refreshWithMeta = (): Promise<Result<ChannelsRefreshMeta>> => {
    if (ctx.inflight) return ctx.inflight
    const task = runChannelsRefresh(ctx).finally(() => {
      if (ctx.inflight === task) ctx.inflight = null
    })
    ctx.inflight = task
    return task
  }

  return {
    async getCached() {
      const current = await ensureLoaded(ctx)
      if (!current) return null
      return toChannelsView(current, isCurrentlyStale(ctx, current))
    },
    refresh: async () => mapOk(await refreshWithMeta(), (meta) => meta.view),
    refreshWithMeta,
    async findVersion(version, track) {
      const current = await ensureLoaded(ctx)
      return current?.tracks[track].versions.find((v) => v.version === version) ?? null
    }
  }
}
