import { describe, expect, it } from 'vitest'
import { couponExpiry, isStartAllowed, usageStatus } from './coupon-rules'

const DAY = 86_400_000
// 固定取一个周二上午作为“现在”
const NOW = new Date(2026, 10, 24, 10, 0, 0).getTime()

describe('推广开始日', () => {
  it('只能选至少一周之后的周六', () => {
    expect(isStartAllowed(new Date(2026, 10, 28).getTime(), NOW)).toBe(false)
    expect(isStartAllowed(new Date(2026, 11, 5).getTime(), NOW)).toBe(true)
    expect(isStartAllowed(new Date(2026, 11, 6).getTime(), NOW)).toBe(false)
    expect(isStartAllowed(new Date(2026, 11, 12).getTime(), NOW)).toBe(true)
  })
})

describe('推广券有效期', () => {
  it('30 天内过期为即将过期', () => {
    expect(couponExpiry(NOW + 31 * DAY, NOW)).toBe('normal')
    expect(couponExpiry(NOW + 5 * DAY, NOW)).toBe('expiring')
    expect(couponExpiry(NOW - 1, NOW)).toBe('expired')
    expect(couponExpiry(null, NOW)).toBe('normal')
  })
})

describe('使用记录状态', () => {
  it('等待中、曝光中、已完成待发送、已完成', () => {
    expect(usageStatus(NOW + DAY, false, NOW)).toBe('waiting')
    expect(usageStatus(NOW - DAY, false, NOW)).toBe('exposing')
    expect(usageStatus(NOW - 7 * DAY, false, NOW)).toBe('pending')
    expect(usageStatus(NOW - 7 * DAY, true, NOW)).toBe('done')
  })
})
