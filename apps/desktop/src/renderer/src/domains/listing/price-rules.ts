/** 定价调整的规则（components.md §4.3.12）：档位邻近、绿宝石范围与旧版的调价幅度。 */
import type { ListingPriceRank } from '../../../../shared/dto/listing'

export interface RankOption {
  /** 档位在配置中的下标，即提交的 price_rank。 */
  readonly value: number
  /** 按价格升序的序号，从 1 开始。 */
  readonly n: number
  readonly price: number
}

/** 钻石档位只能在当前档位上下各一档内调整；尚未设置档位（-100）时给出全部档位。 */
export function rankOptions(ranks: readonly ListingPriceRank[], current: number): RankOption[] {
  const sorted = ranks
    .map((rank, value) => ({ value, price: rank.price }))
    .sort((a, b) => a.price - b.price)
    .map((rank, i) => ({ ...rank, n: i + 1 }))
  const at = sorted.findIndex((rank) => rank.value === current)
  if (current === -100 || at < 0) return sorted
  return sorted.slice(Math.max(0, at - 1), at + 2)
}

export const POINT_RANGE = { min: 10, max: 5000 } as const

/** 价格以 10 为步长，取整到最近的 10 的倍数。 */
export const roundTen = (value: number): number => Math.round(value / 10) * 10

/** 旧版快速改价：钻石为原价的 50%–150% 且不低于 50；绿宝石 10–5000。 */
export function legacyRange(
  type: 'diamond' | 'point',
  original: number
): { min: number; max: number } {
  if (type === 'point') return POINT_RANGE
  return { min: Math.max(50, Math.ceil(original * 0.5)), max: Math.floor(original * 1.5) }
}

export interface PriceSide {
  price: number | null
  rank: number | null
}

/** 档位版的校验：返回第一条错误的文本键，通过时为 null。 */
export function validateRankForm(
  diamond: boolean,
  official: PriceSide,
  channel: PriceSide | null
): string | null {
  const base = 'listing.dialogs.price.'
  if (official.price === null) return `${base}officialPrice`
  if (diamond && official.rank === null) return `${base}officialRankRequired`
  if (!channel) return null
  if (channel.price === null) return `${base}channelPrice`
  if (diamond && channel.rank === null) return `${base}channelRankRequired`
  return channel.price < official.price ? `${base}channelLow` : null
}
