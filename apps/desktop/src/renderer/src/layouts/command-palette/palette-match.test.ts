import { describe, expect, it } from 'vitest'
import {
  loadRecentIds,
  parsePaletteQuery,
  recordRecentId,
  scorePaletteMatch
} from './palette-match'

function memoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => [...store.keys()][index] ?? null,
    removeItem: (key: string) => void store.delete(key),
    setItem: (key: string, value: string) => void store.set(key, value)
  }
}

describe('palette-match', () => {
  it('解析半角与全角前缀并裁剪空白', () => {
    expect(parsePaletteQuery('  >  theme  ')).toEqual({ prefix: '>', text: 'theme' })
    expect(parsePaletteQuery('＞切换主题')).toEqual({ prefix: '>', text: '切换主题' })
    expect(parsePaletteQuery('@demo-pack')).toEqual({ prefix: '@', text: 'demo-pack' })
    expect(parsePaletteQuery('＠地图')).toEqual({ prefix: '@', text: '地图' })
    expect(parsePaletteQuery('?ModAPI')).toEqual({ prefix: '?', text: 'ModAPI' })
    expect(parsePaletteQuery('？实体事件')).toEqual({ prefix: '?', text: '实体事件' })
    expect(parsePaletteQuery('开发套件')).toEqual({ prefix: '', text: '开发套件' })
  })

  it('按精确匹配、前缀、包含、关键词与子序列给分并支持多词交集', () => {
    const exact = scorePaletteMatch('设置', { title: '设置', subtitle: '工具' })
    const prefix = scorePaletteMatch('设置', { title: '设置中心', subtitle: '工具' })
    const substr = scorePaletteMatch('设置', { title: '开发套件设置', subtitle: '工具' })
    const keyword = scorePaletteMatch('mcdk', {
      title: '开发套件',
      subtitle: '设置',
      keywords: ['mcdk', 'tracy']
    })
    const subseq = scorePaletteMatch('dk', { title: 'devpacks', subtitle: '工具' })

    expect(exact).toBeGreaterThan(prefix)
    expect(prefix).toBeGreaterThan(substr)
    expect(substr).toBeGreaterThan(keyword)
    expect(keyword).toBeGreaterThan(subseq)
    expect(subseq).toBeGreaterThan(0)
    expect(
      scorePaletteMatch('设置 mcdk', { title: '开发套件', subtitle: '设置', keywords: ['mcdk'] })
    ).toBeGreaterThan(0)
    expect(
      scorePaletteMatch('设置 不存在', { title: '开发套件', subtitle: '设置', keywords: ['mcdk'] })
    ).toBe(0)
  })

  it('最近使用记录按最近优先去重并限制上限', () => {
    const storage = memoryStorage()
    expect(loadRecentIds(storage)).toEqual([])
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) {
      recordRecentId(id, storage)
    }
    expect(loadRecentIds(storage)).toEqual(['g', 'f', 'e', 'd', 'c', 'b'])
    recordRecentId('d', storage)
    expect(loadRecentIds(storage)).toEqual(['d', 'g', 'f', 'e', 'c', 'b'])
  })
})
