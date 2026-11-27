import { describe, expect, it } from 'vitest'
import { formatBytes } from './format-bytes'

describe('占用空间', () => {
  it('按 1024 进制换算，MB 以上保留一位小数', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1536)).toBe('2 KB')
    expect(formatBytes(5 * 1024 ** 3 + 300 * 1024 ** 2)).toBe('5.3 GB')
  })
})
