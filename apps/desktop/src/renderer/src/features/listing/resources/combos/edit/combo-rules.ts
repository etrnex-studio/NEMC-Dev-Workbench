/** 整合包的表单规则（docs/internal/platform/features/pe-resources.md 一 §5），与网页端逐条一致。 */

export const MIN_ITEMS = 2
export const MAX_ITEMS = 20
/** 合作整合包的锁定、确认与最终确认至少需要 3 个资源。 */
export const UNION_MIN_ITEMS = 3
export const DISCOUNT_MIN = 50
export const DISCOUNT_MAX = 100

interface TypedItem {
  readonly id: string
  readonly name: string
  readonly typeId: number
  readonly sync: boolean
}

export type AddBlocker =
  'duplicate' | 'noLobby' | 'hasLobby' | 'mapOnce' | 'mapWithLobby' | 'lobbyWithMap'

// 地图：类型 1，或同步资源；纯联机大厅：类型 6 且不是同步资源
const isMap = (i: TypedItem) => i.typeId === 1 || i.sync
const isPureLobby = (i: TypedItem) => i.typeId === 6 && !i.sync

/** 添加资源的组合限制；existing 包含整合包已有资源与本次已选资源。 */
export function addBlocker(
  existing: readonly TypedItem[],
  candidate: TypedItem
): AddBlocker | null {
  if (existing.some((i) => i.id === candidate.id || i.name === candidate.name)) return 'duplicate'
  if (isPureLobby(candidate)) return 'noLobby'
  if (existing.some(isPureLobby)) return 'hasLobby'
  if (isMap(candidate) && existing.some(isMap)) return 'mapOnce'
  if (candidate.typeId === 1 && existing.some((i) => i.typeId === 6)) return 'mapWithLobby'
  if (candidate.typeId === 6 && existing.some((i) => i.typeId === 1)) return 'lobbyWithMap'
  return null
}

/** 折后价：parseInt(原价 × 折扣 / 100)。 */
export const discountedPrice = (total: number, percent: number): number =>
  Math.trunc((total * percent) / 100)

/** 每个折扣都要满足 原价 × 折扣 / 100 ≥ 折后价下限。 */
export const meetsMinPrice = (total: number, percent: number, minPrice: number): boolean =>
  (total * percent) / 100 >= minPrice

export interface Period {
  readonly beginAt: number
  readonly endAt: number
}

/** 限时折扣的时段不能重叠。 */
export function overlaps(periods: readonly Period[], candidate?: Period): boolean {
  const all = candidate ? [...periods, candidate] : [...periods]
  const sorted = all.sort((a, b) => a.beginAt - b.beginAt)
  return sorted.some((p, i) => i > 0 && p.beginAt <= (sorted[i - 1]?.endAt ?? -1))
}

/** 资源排序：核心模组始终第一；非核心行上移、下移，到头后循环。 */
export function moveItem<T extends { core: boolean }>(
  items: readonly T[],
  index: number,
  step: -1 | 1
): T[] {
  const coreCount = items.filter((i) => i.core).length
  const span = items.length - coreCount
  if (span < 2 || index < coreCount) return [...items]
  const target = coreCount + ((index - coreCount + step + span) % span)
  const next = [...items]
  const [moved] = next.splice(index, 1)
  if (moved) next.splice(target, 0, moved)
  return next
}

/** 设为核心模组并移到第一位。 */
export function setCore<T extends { id: string; core: boolean }>(
  items: readonly T[],
  id: string
): T[] {
  const marked = items.map((i) => ({ ...i, core: i.id === id }))
  return [...marked.filter((i) => i.core), ...marked.filter((i) => !i.core)]
}
