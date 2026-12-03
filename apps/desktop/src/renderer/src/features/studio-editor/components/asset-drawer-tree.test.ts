/** 资源抽屉虚拟网格窗口与目录树纯函数测试。 */
import { describe, expect, it } from 'vitest'
import { computeVirtualGridWindow } from './asset-drawer-tree'

describe('computeVirtualGridWindow', () => {
  it('computes bounded visible slice and vertical spacers for large file lists', () => {
    const top = computeVirtualGridWindow({ total: 1583, width: 920, height: 320, scrollTop: 0 })
    expect(top.cols).toBe(3)
    expect(top.startIndex).toBe(0)
    expect(top.endIndex).toBeLessThan(80)
    expect(top.topPad).toBe(0)
    expect(top.bottomPad).toBeGreaterThan(0)

    const mid = computeVirtualGridWindow({ total: 1583, width: 920, height: 320, scrollTop: 5000 })
    expect(mid.startIndex).toBeGreaterThan(0)
    expect(mid.endIndex - mid.startIndex).toBeLessThan(80)
    expect(mid.topPad).toBeGreaterThan(0)
    expect(mid.bottomPad).toBeGreaterThan(0)
  })
})
