import { describe, expect, it } from 'vitest'
import { finding } from './finding'
import { mapFindings, projectPathOf, type ProjectContent } from './layout'

describe('包内路径 → 项目路径', () => {
  it('附加包：包的相对路径不变；包在项目根时用 <类型>_pack', () => {
    const content: ProjectContent = {
      type: 'addon',
      packs: [
        { path: 'packs/bp', kind: 'behavior' },
        { path: '.', kind: 'resource' }
      ],
      world: null
    }
    expect(projectPathOf(content, 'packs/bp/scripts/a.py')).toBe('packs/bp/scripts/a.py')
    expect(projectPathOf(content, 'resource_pack/textures/a.png')).toBe('textures/a.png')
    expect(projectPathOf(content, 'README.md')).toBeNull()
  })

  it('材质包：去掉外层文件夹', () => {
    const content: ProjectContent = {
      type: 'texture',
      packs: [{ path: 'rp', kind: 'resource' }],
      world: null
    }
    expect(projectPathOf(content, 'pack/rp/manifest.json')).toBe('rp/manifest.json')
    expect(projectPathOf(content, 'rp/manifest.json')).toBeNull()
  })

  it('世界：world/ 换成世界目录；世界在项目根时去掉', () => {
    const nested: ProjectContent = { type: 'map', packs: [], world: 'saves/w' }
    const atRoot: ProjectContent = { type: 'lobby', packs: [], world: '.' }
    expect(projectPathOf(nested, 'world/level.dat')).toBe('saves/w/level.dat')
    expect(projectPathOf(atRoot, 'world/behavior_packs/bp/a.py')).toBe('behavior_packs/bp/a.py')
    expect(projectPathOf(atRoot, 'world')).toBeNull()
  })

  it('mapFindings 只给有包内路径的结果填项目路径', () => {
    const content: ProjectContent = { type: 'map', packs: [], world: '.' }
    const mapped = mapFindings(
      [finding('level-dat-unreadable', { file: 'world/level.dat' }), finding('world-root')],
      content
    )
    expect(mapped.map((f) => f.projectFile)).toEqual(['level.dat', null])
  })
})
