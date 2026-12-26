import { describe, expect, it } from 'vitest'
import { quotaPoolKey, quotaRatio, quotaTone } from './listing-quota'

describe('listing-quota', () => {
  it('解析已知池文案键并透传未知池名', () => {
    expect(quotaPoolKey('skin')).toBe('listing.quota.pools.skin')
    expect(quotaPoolKey('nonSkin')).toBe('listing.quota.pools.nonSkin')
    expect(quotaPoolKey('custom_very_long_pool_name')).toBeNull()
  })

  it('按限额阈值返回不限制/正常/预警/满额色调并夹紧进度比例', () => {
    expect(quotaTone({ used: 5, limit: 0 })).toBe('unlimited')
    expect(quotaRatio({ used: 5, limit: 0 })).toBe(0)

    expect(quotaTone({ used: 2, limit: 100 })).toBe('normal')
    expect(quotaRatio({ used: 2, limit: 100 })).toBe(0.02)

    expect(quotaTone({ used: 16, limit: 20 })).toBe('warn')
    expect(quotaRatio({ used: 16, limit: 20 })).toBe(0.8)

    expect(quotaTone({ used: 20, limit: 20 })).toBe('full')
    expect(quotaTone({ used: 25, limit: 20 })).toBe('full')
    expect(quotaRatio({ used: 25, limit: 20 })).toBe(1)
  })
})
