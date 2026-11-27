import { describe, expect, it } from 'vitest'
import { newProjectId } from './project-id'

const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/

describe('newProjectId', () => {
  it('是 26 位 Crockford Base32', () => {
    for (let i = 0; i < 50; i += 1) expect(newProjectId()).toMatch(ULID)
  })

  it('前 10 位编码毫秒时间', () => {
    expect(newProjectId(0).slice(0, 10)).toBe('0000000000')
    expect(newProjectId(1469918176385).slice(0, 10)).toBe('01ARYZ6S41')
  })

  it('按时间排序，同一毫秒内也不重复', () => {
    const ids = [1, 2, 1000, 1_700_000_000_000].map((t) => newProjectId(t))
    expect([...ids].sort()).toEqual(ids)
    const same = new Set(Array.from({ length: 200 }, () => newProjectId(5)))
    expect(same.size).toBe(200)
  })
})
