import { describe, expect, it } from 'vitest'
import {
  addBlocker,
  discountedPrice,
  meetsMinPrice,
  moveItem,
  overlaps,
  setCore
} from './combo-rules'

const item = (id: string, typeId: number, sync = false) => ({ id, name: id, typeId, sync })

describe('整合包规则', () => {
  it('地图唯一、不能加纯联机大厅、地图与联机大厅互斥、按名称去重', () => {
    expect(addBlocker([item('a', 1)], item('b', 1))).toBe('mapOnce')
    expect(addBlocker([item('a', 1)], item('b', 6, true))).toBe('mapOnce')
    expect(addBlocker([], item('b', 6))).toBe('noLobby')
    expect(addBlocker([item('a', 6)], item('b', 2))).toBe('hasLobby')
    expect(addBlocker([item('a', 6, true)], item('b', 1))).toBe('mapOnce')
    expect(addBlocker([item('a', 2)], item('a', 3))).toBe('duplicate')
    expect(addBlocker([item('a', 2)], item('b', 1))).toBeNull()
  })

  it('折后价取整、下限与时段重叠', () => {
    expect(discountedPrice(399, 90)).toBe(359)
    expect(meetsMinPrice(200, 50, 100)).toBe(true)
    expect(meetsMinPrice(199, 50, 100)).toBe(false)
    expect(overlaps([{ beginAt: 0, endAt: 10 }], { beginAt: 10, endAt: 20 })).toBe(true)
    expect(overlaps([{ beginAt: 0, endAt: 9 }], { beginAt: 10, endAt: 20 })).toBe(false)
  })

  it('核心模组固定第一，其余上下移动循环', () => {
    const rows = [
      { id: 'c', core: true },
      { id: 'a', core: false },
      { id: 'b', core: false }
    ]
    expect(moveItem(rows, 1, -1).map((r) => r.id)).toEqual(['c', 'b', 'a'])
    expect(moveItem(rows, 2, 1).map((r) => r.id)).toEqual(['c', 'b', 'a'])
    expect(moveItem(rows, 0, 1).map((r) => r.id)).toEqual(['c', 'a', 'b'])
    expect(setCore(rows, 'b').map((r) => `${r.id}${r.core ? '*' : ''}`)).toEqual(['b*', 'c', 'a'])
  })
})
