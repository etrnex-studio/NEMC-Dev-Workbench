import { describe, expect, it } from 'vitest'
import { compareVersions } from './version'

describe('compareVersions', () => {
  it('compares dotted numbers segment by segment', () => {
    expect(compareVersions('1.6.5', '1.6.10')).toBe(-1)
    expect(compareVersions('2.47.1', '2.31.0')).toBe(1)
    expect(compareVersions('3.10.0.467018', '3.10.0.467018')).toBe(0)
  })

  it('treats missing or non-numeric segments as zero', () => {
    expect(compareVersions('1.2', '1.2.0')).toBe(0)
    expect(compareVersions('1.2.x', '1.2.0')).toBe(0)
    expect(compareVersions('1.2.1', '1.2')).toBe(1)
  })
})
