import type { ListingDetail, ListingQuery, NemcClient } from '@workbench/nemc-api'
import { isOk, ok, runPool, type Result } from '@workbench/shared'
import {
  isPlatformCarouselSlot,
  PLATFORM_ICON_SLOT,
  type ItemBackgroundImage,
  type ItemBrief,
  type ListingCounts,
  type ListingCountsRequest
} from '../../../../shared/dto/listing'
import { safeImageUrl } from '../../../infra/image-url'

const TTL_MS = 10 * 60_000
const CONCURRENCY = 3

interface Entry {
  readonly at: number
  readonly brief: ItemBrief
}

// 每个账号的客户端各自缓存，切换账号不会串数据
const caches = new WeakMap<NemcClient, Map<string, Entry>>()

function cacheOf(client: NemcClient): Map<string, Entry> {
  const existing = caches.get(client)
  if (existing) return existing
  const created = new Map<string, Entry>()
  caches.set(client, created)
  return created
}

function collectBackgroundImages(d: ListingDetail): ItemBackgroundImage[] {
  const carousels: ItemBackgroundImage[] = d.images
    .filter((image) => isPlatformCarouselSlot(image.slotId))
    .sort((a, b) => a.slotId - b.slotId)
    .map((image) => ({
      kind: 'slot' as const,
      slotId: image.slotId,
      url: safeImageUrl(image.url)
    }))
    .filter((image) => image.url !== '')
  const extras: ItemBackgroundImage[] = []
  const banner = safeImageUrl(d.bannerUrl)
  if (banner) extras.push({ kind: 'banner', url: banner })
  d.videos.forEach((video, index) => {
    const cover = safeImageUrl(video.coverUrl)
    if (cover) extras.push({ kind: 'video-cover', index, url: cover })
  })
  return [...carousels, ...extras]
}

async function readBrief(
  client: NemcClient,
  id: string,
  typeNames: Readonly<Record<number, string>>
): Promise<ItemBrief | null> {
  const detail = await client.listing.detail(id)
  if (!isOk(detail)) return null
  const d = detail.value
  const icon = d.images.find((image) => image.slotId === PLATFORM_ICON_SLOT)?.url ?? ''
  return {
    id,
    name: d.name,
    iconUrl: safeImageUrl(icon),
    backgroundImages: collectBackgroundImages(d),
    typeName: typeNames[d.type] ?? '',
    status: d.status,
    priceType: d.price.priceType
  }
}

/** 组件简要信息：先用缓存，其余按并发上限读取详情；读取失败的组件不出现在结果里。 */
export async function loadBriefs(
  client: NemcClient,
  ids: readonly string[],
  now = Date.now()
): Promise<Result<ItemBrief[]>> {
  const cache = cacheOf(client)
  const fresh = (id: string): ItemBrief | null => {
    const entry = cache.get(id)
    return entry && now - entry.at < TTL_MS ? entry.brief : null
  }
  const queue = [...new Set(ids)].filter((id) => !fresh(id))
  if (queue.length > 0) {
    const types = await client.siteConfig.peItemTypes()
    const names = isOk(types) ? types.value : {}
    await runPool(queue, { limit: CONCURRENCY }, async (id) => {
      const brief = await readBrief(client, id, names)
      if (brief) cache.set(id, { at: now, brief })
    })
  }
  return ok(ids.map(fresh).filter((b): b is ItemBrief => b !== null))
}

const COUNT_QUERY: ListingQuery = {
  start: 0,
  span: 1,
  keyword: '',
  statuses: [],
  types: [],
  playPlan: null,
  sort: null
}

/** 计数用每页一条的列表请求读取总数；总数读取失败时整体失败，单项失败时跳过该项。 */
export async function loadCounts(
  client: NemcClient,
  request: ListingCountsRequest
): Promise<Result<ListingCounts>> {
  const totalOf = async (query: Partial<ListingQuery>): Promise<number | null> => {
    const page = await client.listing.list({ ...COUNT_QUERY, ...query })
    return isOk(page) ? page.value.total : null
  }
  // 总数与各项计数同时请求，一次往返
  const [all, types, statuses] = await Promise.all([
    client.listing.list(COUNT_QUERY),
    Promise.all(request.types.map(async (t) => [t, await totalOf({ types: [t] })] as const)),
    Promise.all(request.statuses.map(async (s) => [s, await totalOf({ statuses: [s] })] as const))
  ])
  if (!isOk(all)) return all
  const known = <K>(pairs: readonly (readonly [K, number | null])[]) =>
    pairs.filter((p): p is readonly [K, number] => p[1] !== null)
  return ok({
    total: all.value.total,
    types: Object.fromEntries(known(types)),
    statuses: Object.fromEntries(known(statuses))
  })
}
