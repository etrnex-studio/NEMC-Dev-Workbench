import { describe, expect, it } from 'vitest'
import type { PerfNode } from '../../../../../shared/dto/logs'
import { hueOf, layoutFlame, rectAt } from './flame-layout'
import { formatNs, hotPath, locationOf } from './perf-format'

const node = (name: string, total: number, children: PerfNode[] = []): PerfNode => ({
  id: total,
  name,
  file: '',
  line: 0,
  calls: 1,
  total,
  self: total - children.reduce((n, c) => n + c.total, 0),
  children
})

const tree = [node('tick', 100, [node('a', 60, [node('a1', 30)]), node('b', 39), node('tiny', 1)])]

describe('layoutFlame', () => {
  it('splits width by total time and skips nodes narrower than the minimum', () => {
    const rects = layoutFlame(tree, 200, 3)
    expect(rects.map((r) => [r.node.name, r.x, r.w, r.depth])).toEqual([
      ['tick', 0, 200, 0],
      ['a', 0, 120, 1],
      ['a1', 0, 60, 2],
      ['b', 120, 78, 1]
    ])
  })

  it('finds the rect under a point', () => {
    const rects = layoutFlame(tree, 200)
    expect(rectAt(rects, { x: 130, y: 25 }, 20)?.node.name).toBe('b')
    expect(rectAt(rects, { x: 130, y: 45 }, 20)).toBeNull()
  })

  it('gives the same name the same warm hue', () => {
    expect(hueOf('tick')).toBe(hueOf('tick'))
    expect(hueOf('anything')).toBeGreaterThanOrEqual(8)
    expect(hueOf('anything')).toBeLessThan(50)
  })
})

describe('perf format', () => {
  it('picks a readable unit for nanoseconds', () => {
    expect(formatNs(512)).toBe('512 ns')
    expect(formatNs(12_340)).toBe('12.3 µs')
    expect(formatNs(4_560_000)).toBe('4.56 ms')
    expect(formatNs(2_000_000_000)).toBe('2.00 s')
  })

  it('shows the file name and line of a source location', () => {
    expect(locationOf('D:\\src\\world\\Level.cpp', 42)).toBe('Level.cpp:42')
    expect(locationOf('', 0)).toBe('')
  })

  it('follows the most expensive child on each level', () => {
    expect(hotPath(tree, 5).map((n) => n.name)).toEqual(['tick', 'a', 'a1'])
  })
})
