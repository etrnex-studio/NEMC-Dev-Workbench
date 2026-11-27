import { describe, expect, it } from 'vitest'
import { editDependencies, renameDependency } from './edit-dependencies'
import { readManifest } from './manifest'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

const WITH_DEPS = `{
  // 行为包
  "format_version": 2,
  "header": { "name": "示例", "uuid": "11111111-1111-4111-8111-111111111111", "version": [1, 0, 0] },
  "modules": [],
  "dependencies": [
    { "module_name": "@minecraft/server", "version": "1.0.0" },
    { "uuid": "${A}", "version": [1, 0, 0] }
  ],
  "metadata": { "authors": ["x"] }
}
`

describe('editDependencies', () => {
  it('追加依赖时保留注释、键序与脚本模块依赖', () => {
    const out = editDependencies(WITH_DEPS, { add: [{ uuid: B, version: [2, 1, 0] }], remove: [] })
    expect(out).toContain('// 行为包')
    expect(out).toContain('"module_name": "@minecraft/server"')
    expect(out).toContain('"version": [2, 1, 0]')
    expect(out?.indexOf('"dependencies"')).toBeLessThan(out?.indexOf('"metadata"') ?? 0)
    expect(readManifest(out ?? '')?.dependencies.map((d) => d.uuid)).toEqual([A, B])
  })

  it('删除依赖只动对应条目', () => {
    const out = editDependencies(WITH_DEPS, { add: [], remove: [A.toUpperCase()] })
    expect(readManifest(out ?? '')?.dependencies).toEqual([])
    expect(out).toContain('@minecraft/server')
  })

  it('已有且版本相同时原样返回', () => {
    expect(
      editDependencies(WITH_DEPS, { add: [{ uuid: A, version: [1, 0, 0] }], remove: [] })
    ).toBe(WITH_DEPS)
  })

  it('版本不同时替换旧条目', () => {
    const out = editDependencies(WITH_DEPS, { add: [{ uuid: A, version: [1, 2, 0] }], remove: [] })
    expect(readManifest(out ?? '')?.dependencies).toEqual([{ uuid: A, version: [1, 2, 0] }])
  })

  it('没有 dependencies 时插到根对象末尾', () => {
    const text = '{\n    "format_version": 2,\n    "header": { "uuid": "x" }\n}\n'
    const out = editDependencies(text, { add: [{ uuid: B, version: [1, 0, 0] }], remove: [] })
    expect(out).toBe(
      '{\n    "format_version": 2,\n    "header": { "uuid": "x" },\n    "dependencies": [\n      {\n        "uuid": "' +
        B +
        '",\n        "version": [1, 0, 0]\n      }\n    ]\n}\n'
    )
  })

  it('不是 JSON 对象时返回 null', () => {
    expect(editDependencies('[1]', { add: [], remove: [] })).toBeNull()
  })
})

describe('renameDependency', () => {
  it('只换指向原 UUID 的依赖，版本、位置、注释与脚本模块依赖不变', () => {
    const out = renameDependency(WITH_DEPS, A.toUpperCase(), B)
    expect(out).toBe(WITH_DEPS.replace(A, B))
    expect(readManifest(out ?? '')?.dependencies).toEqual([{ uuid: B, version: [1, 0, 0] }])
  })

  it('没有这条依赖时原样返回，不是 JSON 对象时返回 null', () => {
    expect(renameDependency(WITH_DEPS, B, A)).toBe(WITH_DEPS)
    expect(renameDependency('{ "header": {} }', A, B)).toBe('{ "header": {} }')
    expect(renameDependency('{ broken', A, B)).toBeNull()
  })
})
