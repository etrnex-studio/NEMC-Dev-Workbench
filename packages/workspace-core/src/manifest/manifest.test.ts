import { describe, expect, it } from 'vitest'
import { classifyManifest, packKind, readManifest, type Manifest } from './manifest'

const BP = `{
  // 行为包
  "format_version": 2,
  "header": {
    "name": "示例",
    "description": "说明",
    "uuid": "AAAAAAAA-1111-2222-3333-444444444444",
    "version": [1, 2, 3],
    "min_engine_version": [1, 18, 0],
  },
  "modules": [{ "type": "data", "uuid": "bbbbbbbb-1111-2222-3333-444444444444", "version": [1, 0, 0] }],
  "dependencies": [
    { "uuid": "CCCCCCCC-1111-2222-3333-444444444444", "version": [1, 0, 0] },
    { "module_name": "@minecraft/server", "version": "1.0.0" }
  ]
}`

function withModules(...types: string[]): Manifest {
  return {
    formatVersion: 2,
    header: { name: '', description: '', uuid: '', version: [], minEngineVersion: [] },
    modules: types.map((type) => ({ type, uuid: '', version: [] })),
    dependencies: []
  }
}

describe('readManifest', () => {
  it('读取带注释与尾随逗号的 manifest，UUID 转为小写', () => {
    expect(readManifest(BP)).toEqual({
      formatVersion: 2,
      header: {
        name: '示例',
        description: '说明',
        uuid: 'aaaaaaaa-1111-2222-3333-444444444444',
        version: [1, 2, 3],
        minEngineVersion: [1, 18, 0]
      },
      modules: [{ type: 'data', uuid: 'bbbbbbbb-1111-2222-3333-444444444444', version: [1, 0, 0] }],
      dependencies: [{ uuid: 'cccccccc-1111-2222-3333-444444444444', version: [1, 0, 0] }]
    })
  })

  it('缺失或类型不符的字段取默认值', () => {
    expect(readManifest('{"header": "x", "modules": [1, {"type": 3}]}')).toEqual({
      formatVersion: null,
      header: { name: '', description: '', uuid: '', version: [], minEngineVersion: [] },
      modules: [{ type: '', uuid: '', version: [] }],
      dependencies: []
    })
  })

  it('版本号接受 "1.2.3" 字符串', () => {
    const text = '{"format_version": 3, "header": {"version": "1.2.3-beta"}}'
    expect(readManifest(text)?.header.version).toEqual([1, 2, 3])
    expect(readManifest(text)?.formatVersion).toBe(3)
  })

  it('不是 JSON 对象时返回 null', () => {
    expect(readManifest('[]')).toBeNull()
    expect(readManifest('{')).toBeNull()
  })
})

describe('packKind', () => {
  it.each([
    [['data'], 'behavior'],
    [['script'], 'behavior'],
    [['client_data'], 'behavior'],
    [['data', 'script'], 'behavior'],
    [['resources'], 'resource'],
    [['world_template'], 'world'],
    [['skin_pack'], 'skin'],
    [['interface'], 'unknown'],
    [[], 'unknown']
  ] as const)('%j → %s', (types, kind) => {
    expect(packKind(withModules(...types))).toBe(kind)
  })

  it('模块类型不区分大小写', () => {
    expect(packKind(withModules('Resources'))).toBe('resource')
  })
})

describe('classifyManifest', () => {
  it('区分基岩版 manifest、非基岩版清单与无效 JSON', () => {
    expect(classifyManifest(BP).kind).toBe('bedrock')
    expect(classifyManifest('{"name":"web","icons":[]}').kind).toBe('other')
    expect(classifyManifest('{"header":{}}').kind).toBe('other')
    expect(classifyManifest('{').kind).toBe('invalid')
  })
})
