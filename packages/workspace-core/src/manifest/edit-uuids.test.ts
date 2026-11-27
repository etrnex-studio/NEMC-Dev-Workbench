import { describe, expect, it } from 'vitest'
import { editPackUuids } from './edit-uuids'
import { readManifest } from './manifest'

const DEP = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'

const TEXT = `{
  // 行为包
  "format_version": 2,
  "header": {
    "name": "示例",
    "uuid": "11111111-1111-4111-8111-111111111111",
    "version": [1, 0, 0]
  },
  "modules": [
    { "type": "data", "uuid": "22222222-2222-4222-8222-222222222222", "version": [1, 0, 0] },
    { "type": "script", "version": [1, 0, 0] },
    { "type": "client_data", "uuid": "33333333-3333-4333-8333-333333333333" }
  ],
  "dependencies": [{ "uuid": "${DEP}", "version": [1, 0, 0] }]
}
`

/** 依次给出 n1、n2…… 结尾的 UUID，便于断言。 */
function counter(): () => string {
  let n = 0
  return () => `aaaaaaaa-aaaa-4aaa-8aaa-${String(++n).padStart(12, '0')}`
}

describe('editPackUuids', () => {
  it('换掉 header 与各模块的 uuid，注释、键序、依赖与没有 uuid 的模块不变', () => {
    const out = editPackUuids(TEXT, counter())
    expect(out).toMatchObject({
      from: '11111111-1111-4111-8111-111111111111',
      to: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
      modules: 2
    })
    const text = out?.text ?? ''
    expect(text).toContain('// 行为包')
    expect(text).toContain('{ "type": "script", "version": [1, 0, 0] }')
    const manifest = readManifest(text)
    expect(manifest?.header.uuid).toBe('aaaaaaaa-aaaa-4aaa-8aaa-000000000001')
    expect(manifest?.modules.map((m) => m.uuid)).toEqual([
      'aaaaaaaa-aaaa-4aaa-8aaa-000000000002',
      '',
      'aaaaaaaa-aaaa-4aaa-8aaa-000000000003'
    ])
    expect(manifest?.dependencies.map((d) => d.uuid)).toEqual([DEP])
    expect(text.replaceAll(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'U')).toBe(
      TEXT.replaceAll(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'U')
    )
  })

  it('无法解析、没有 header 或 header 没有 uuid 时返回 null', () => {
    expect(editPackUuids('{ broken', counter())).toBeNull()
    expect(editPackUuids('{ "modules": [] }', counter())).toBeNull()
    expect(editPackUuids('{ "header": { "name": "x" } }', counter())).toBeNull()
    expect(editPackUuids('{ "header": { "uuid": "" } }', counter())).toBeNull()
  })
})
