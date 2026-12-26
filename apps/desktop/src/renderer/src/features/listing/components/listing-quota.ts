/** 提审额度条的纯展示映射：池文案键、阈值色调与进度比例。 */
import type { SubmissionQuotaItem } from '../../../../../shared/dto/listing'

export type QuotaTone = 'unlimited' | 'normal' | 'warn' | 'full'

const KNOWN_POOL_KEYS: Readonly<Record<string, string>> = {
  skin: 'listing.quota.pools.skin',
  nonSkin: 'listing.quota.pools.nonSkin'
}

export function quotaPoolKey(pool: string): string | null {
  return KNOWN_POOL_KEYS[pool] ?? null
}

export function quotaTone(item: Pick<SubmissionQuotaItem, 'used' | 'limit'>): QuotaTone {
  if (item.limit <= 0) return 'unlimited'
  if (item.used >= item.limit) return 'full'
  if (item.used / item.limit >= 0.8) return 'warn'
  return 'normal'
}

export function quotaRatio(item: Pick<SubmissionQuotaItem, 'used' | 'limit'>): number {
  if (item.limit <= 0) return 0
  return Math.max(0, Math.min(1, item.used / item.limit))
}
