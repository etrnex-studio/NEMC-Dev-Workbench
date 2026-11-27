import { describe, expect, it } from 'vitest'
import { editHeader } from './edit-header'
import { readManifest } from './manifest'

const SOURCE = `{
  // 行为包
  "format_version": 2,
  "header": {
    "name": "旧名称",
    "description": "旧描述", /* 保留 */
    "uuid": "11111111-1111-1111-1111-111111111111",
    "version": [1, 0, 0]
  },
  "modules": [
    { "type": "data", "uuid": "22222222-2222-2222-2222-222222222222", "version": [1, 0, 0] },
    { "type": "script", "uuid": "33333333-3333-3333-3333-333333333333", "version": [0, 1, 0] }
  ]
}
`

describe('editHeader', () => {
  it('只替换改动的值，注释、键序与缩进不变', () => {
    const next = editHeader(SOURCE, { name: '新名称 "引号"', description: '旧描述' }) ?? ''
    expect(next).toBe(SOURCE.replace('"旧名称"', '"新名称 \\"引号\\""'))
    expect(readManifest(next)?.header.name).toBe('新名称 "引号"')
  })

  it('改版本时，modules 中与原版本相同的一起改', () => {
    const next = editHeader(SOURCE, { version: [1, 2, 3] }) ?? ''
    const manifest = readManifest(next)
    expect(manifest?.header.version).toEqual([1, 2, 3])
    expect(manifest?.modules.map((m) => m.version)).toEqual([
      [1, 2, 3],
      [0, 1, 0]
    ])
    expect(next).toContain('"version": [1, 2, 3]\n  },')
  })

  it('缺少的键插到 header 末尾，缩进对齐', () => {
    const next = editHeader(SOURCE, { minEngineVersion: [1, 20, 0] }) ?? ''
    expect(next).toContain('"version": [1, 0, 0],\n    "min_engine_version": [1, 20, 0]\n  },')
    expect(readManifest(next)?.header.minEngineVersion).toEqual([1, 20, 0])
  })

  it('字符串写法的版本仍写成字符串', () => {
    const text = '{"header":{"name":"a","version":"1.0.0"},"modules":[{"version":"1.0.0"}]}'
    expect(editHeader(text, { version: [2, 0, 0] })).toBe(
      '{"header":{"name":"a","version":"2.0.0"},"modules":[{"version":"2.0.0"}]}'
    )
  })

  it('没有变化时原样返回，没有 header 时返回 null', () => {
    expect(editHeader(SOURCE, { name: '旧名称', version: [1, 0, 0] })).toBe(SOURCE)
    expect(editHeader('{"modules": []}', { name: 'x' })).toBeNull()
    expect(editHeader('not json', { name: 'x' })).toBeNull()
  })
})
