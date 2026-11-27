import { describe, expect, it } from 'vitest'
import { mapWorkType, parseWorkConfig, type WorkConfig } from './work-config'

function config(patch: Partial<WorkConfig>): WorkConfig {
  return {
    uid: 'u',
    name: '',
    description: '',
    type: 7,
    typeName: 'AddOn',
    language: 'cpp',
    customWorkDir: '',
    versions: [],
    tags: [],
    updatedAt: null,
    ...patch
  }
}

describe('parseWorkConfig', () => {
  it('读取标准键名，容忍注释与尾随逗号', () => {
    const text = `\uFEFF{
      // 作品配置
      "UID": "0123456789abcdef0123456789abcdef",
      "Name": " 农场 ",
      "Description": "说明",
      "Type": 7,
      "Language": 0,
      "CustomWorkDir": "",
      "Versions": ["1.0.0", 2],
      "CustomTags": ["农场", ""],
      "UpdateTime": 1700000000,
    }`
    expect(parseWorkConfig(text)).toEqual({
      uid: '0123456789abcdef0123456789abcdef',
      name: '农场',
      description: '说明',
      type: 7,
      typeName: 'AddOn',
      language: 'cpp',
      customWorkDir: '',
      versions: ['1.0.0', '2'],
      tags: ['农场'],
      updatedAt: 1_700_000_000_000
    })
  })

  it('接受小写键名与字符串形式的数字', () => {
    const text =
      '{"uid": 42, "name": "x", "type": "1", "language": "1", "customWorkDir": "D:/w", "updateTime": 1700000000000}'
    expect(parseWorkConfig(text)).toMatchObject({
      uid: '42',
      type: 1,
      typeName: 'Map',
      language: 'java',
      customWorkDir: 'D:/w',
      updatedAt: 1_700_000_000_000
    })
  })

  it('缺少类型时为 -1，标签可以是逗号分隔的字符串', () => {
    expect(parseWorkConfig('{"CustomTags": "a, b，c"}')).toMatchObject({
      type: -1,
      typeName: 'Unknown',
      language: 'unknown',
      tags: ['a', 'b', 'c']
    })
  })

  it('不是 JSON 对象时返回 null', () => {
    expect(parseWorkConfig('[]')).toBeNull()
    expect(parseWorkConfig('not json')).toBeNull()
  })
})

describe('mapWorkType', () => {
  it.each([
    ['Map', 'map'],
    ['MultiMap', 'lobby'],
    ['AddOn', 'addon'],
    ['Mod', 'addon'],
    ['GamePlay', 'addon'],
    ['Material', 'texture'],
    ['ResourcePack', 'texture']
  ])('%s → %s', (typeName, type) => {
    expect(mapWorkType(config({ typeName }))).toEqual({ type })
  })

  it.each(['Light', 'Skin', 'Other', 'All', 'Unknown'])('%s 不能导入并给出原因', (typeName) => {
    const mapped = mapWorkType(config({ typeName }))
    expect('unsupported' in mapped && mapped.unsupported.length > 0).toBe(true)
  })

  it('Java 版作品不能导入', () => {
    expect(mapWorkType(config({ language: 'java' }))).toEqual({
      unsupported: '不支持导入 Java 版作品'
    })
  })

  it('语言未知时按类型处理', () => {
    expect(mapWorkType(config({ language: 'unknown', typeName: 'Map' }))).toEqual({ type: 'map' })
  })
})
