import type { ListingQuery, NemcClient } from '@workbench/nemc-api'
import { isOk, ok, type Result } from '@workbench/shared'
import type { ItemBrief, ListingCounts, ListingCountsRequest } from '../../../../shared/dto/listing'
import { safeImageUrl } from '../../../infra/image-url'

/** mc_consts 的图片槽位 5 是 256×256 的组件图标（docs/internal/platform/features/components.md §8.2）。 */
const ICON_SLOT = 5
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

async function readBrief(
  client: NemcClient,
  id: string,
  typeNames: Readonly<Record<number, string>>
): Promise<ItemBrief | null> {
  const detail = await client.listing.detail(id)
  if (!isOk(detail)) return null
  const d = detail.value
  const icon = d.images.find((image) => image.slotId === ICON_SLOT)?.url ?? ''
  return {
    id,
    name: d.name,
    iconUrl: safeImageUrl(icon),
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
    const worker = async (): Promise<void> => {
      for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
        const brief = await readBrief(client, id, names)
        if (brief) cache.set(id, { at: now, brief })
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker))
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
