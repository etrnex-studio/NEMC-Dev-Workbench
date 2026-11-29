import { describe, expect, it } from 'vitest'
import { mapConcurrent, runPool } from './concurrency'

describe('concurrency', () => {
  it('mapConcurrent 按原始顺序返回并遵守并发上限', async () => {
    let active = 0
    let peak = 0
    const result = await mapConcurrent([1, 2, 3, 4, 5, 6], 2, async (n) => {
      active += 1
      peak = Math.max(peak, active)
      await new Promise((r) => setTimeout(r, 10))
      active -= 1
      return n * 10
    })
    expect(result).toEqual([10, 20, 30, 40, 50, 60])
    expect(peak).toBeLessThanOrEqual(2)
  })

  it('runPool 在 stop 返回 true 后停止派发剩余任务', async () => {
    const seen: number[] = []
    await runPool([1, 2, 3, 4, 5], { limit: 1, stop: () => seen.length >= 2 }, async (n) => {
      seen.push(n)
    })
    expect(seen).toEqual([1, 2])
  })
})
