import { describe, expect, it } from 'vitest'
import {
  defaultFolder,
  folderValid,
  layoutOf,
  packMoves,
  packTarget,
  type PackLayout
} from './pack-layout'

const world = (path: string | null) => ({
  path,
  levelName: null,
  level: null,
  neverEntered: true,
  hasIcon: false,
  packs: []
})

describe('包的位置', () => {
  it('世界类项目放进世界目录的容器，其他类型放在项目根', () => {
    const root = layoutOf({ type: 'map', world: world('.') })
    const nested = layoutOf({ type: 'lobby', world: world('world') })
    const addon = layoutOf({ type: 'addon', world: null })
    expect(packTarget(root, 'behavior', 'farm')).toBe('behavior_packs/farm')
    expect(packTarget(nested, 'resource', 'farm')).toBe('world/resource_packs/farm')
    expect(packTarget(addon, 'behavior', 'farm')).toBe('farm')
  })

  it('还没有世界时按项目根计算', () => {
    expect(layoutOf({ type: 'map', world: world(null) })).toEqual({ world: true, base: '' })
  })
})

describe('新包的文件夹名', () => {
  const none = () => false

  it('ASCII 名称：小写，其他字符换成下划线', () => {
    expect(defaultFolder('Star Farm-2!', 'behavior', none)).toBe('star_farm_2')
    expect(defaultFolder('a'.repeat(50), 'behavior', none)).toHaveLength(40)
  })

  it('含中文或生成为空时用 <种类>_pack_<n>', () => {
    expect(defaultFolder('星露农场', 'resource', none)).toBe('resource_pack_1')
    expect(defaultFolder('Star 农场', 'behavior', none)).toBe('behavior_pack_1')
    expect(defaultFolder('!!!', 'behavior', none)).toBe('behavior_pack_1')
  })

  it('已被占用时顺延编号', () => {
    const taken = new Set(['farm', 'farm_2', 'behavior_pack_1'])
    const has = (f: string) => taken.has(f)
    expect(defaultFolder('Farm', 'behavior', has)).toBe('farm_3')
    expect(defaultFolder('农场', 'behavior', has)).toBe('behavior_pack_2')
  })

  it('校验：小写字母、数字与下划线，1 到 40 位', () => {
    expect(folderValid('farm_bp2')).toBe(true)
    expect(folderValid('Farm')).toBe(false)
    expect(folderValid('farm-bp')).toBe(false)
    expect(folderValid('')).toBe(false)
    expect(folderValid('a'.repeat(41))).toBe(false)
  })
})

describe('创建世界时移动的包', () => {
  it('不在容器里的包移进对应的容器，已在容器里的不动', () => {
    const packs = [
      { path: 'behavior_pack', kind: 'behavior' as const },
      { path: 'packs/farm_rp', kind: 'resource' as const },
      { path: 'behavior_packs/farm_bp', kind: 'behavior' as const }
    ]
    expect(packMoves(packs)).toEqual([
      { from: 'behavior_pack', to: 'behavior_packs/behavior_pack' },
      { from: 'packs/farm_rp', to: 'resource_packs/farm_rp' }
    ])
  })

  it('项目根本身是包时不移动（主进程拒绝创建）', () => {
    const layout: PackLayout = { world: true, base: '' }
    expect(packMoves([{ path: '.', kind: 'behavior' }])).toEqual([])
    expect(packTarget(layout, 'behavior', 'x')).toBe('behavior_packs/x')
  })
})
