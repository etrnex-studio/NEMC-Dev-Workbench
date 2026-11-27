import { isOk } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { parseWorkbench, serializeWorkbench } from './workbench'
import type { WorkbenchFile } from './workbench.types'

const ID = '01JD7Q2V9K6Q3W8Y5N4M2R1T0S'

const FULL: WorkbenchFile = {
  version: 1,
  id: ID,
  name: '星露农场扩展',
  description: '一个示例',
  type: 'addon',
  packs: [
    { path: 'behavior_pack', kind: 'behavior' },
    { path: 'resource_pack', kind: 'resource' }
  ],
  tags: ['农场'],
  createdWith: { method: 'template', template: 'blank', workbench: '0.1.0' },
  owner: { name: '像素工坊', accountKey: 'k', salt: 's' },
  bindings: [
    {
      channel: 'pe',
      componentId: '1',
      accountKey: 'k',
      uuids: { '11111111-1111-4111-8111-111111111111': '22222222-2222-4222-8222-222222222222' },
      keepUuids: false
    }
  ],
  relations: [
    {
      type: 'depends',
      project: '01JE0000000000000000000000',
      name: '核心库',
      repo: 'https://github.com/a/b.git'
    }
  ],
  appearance: { cover: { source: 'gradient', preset: 3 }, background: 'background.jpg' },
  publish: { uuidPerComponent: false }
}

function parseObject(value: Record<string, unknown>) {
  return parseWorkbench(JSON.stringify({ ...minimal(), ...value }))
}

function minimal(): Record<string, unknown> {
  return {
    version: 1,
    id: ID,
    name: '项目',
    type: 'texture',
    packs: [],
    createdWith: { method: 'register' }
  }
}

describe('serializeWorkbench / parseWorkbench', () => {
  it('往返一致，键序固定，末尾换行', () => {
    const text = serializeWorkbench(FULL)
    expect(text.endsWith('}\n')).toBe(true)
    expect(Object.keys(JSON.parse(text) as object)).toEqual([
      'version',
      'id',
      'name',
      'description',
      'type',
      'packs',
      'tags',
      'createdWith',
      'owner',
      'bindings',
      'relations',
      'appearance',
      'publish'
    ])
    expect(parseWorkbench(text)).toEqual({ kind: 'ok', value: FULL })
  })

  it('乱序与多余的键在序列化后被整理', () => {
    const reversed = Object.fromEntries(Object.entries({ ...FULL, stray: 1 }).reverse())
    const text = serializeWorkbench(reversed as unknown as WorkbenchFile)
    expect(text).not.toContain('stray')
    expect(text).toBe(serializeWorkbench(FULL))
  })

  it('可选字段缺失时取默认值，未知键与不合法的关联丢弃', () => {
    const result = parseObject({
      unknown: true,
      relations: [
        { any: 'thing' },
        { type: 'depends', project: ID, name: '自己' },
        { type: 'depends', project: '01je0000000000000000000000', name: 'A', repo: 'http://x' },
        { type: 'depends', project: '01JE0000000000000000000000', name: '重复' }
      ]
    })
    expect(result).toEqual({
      kind: 'ok',
      value: {
        version: 1,
        id: ID,
        name: '项目',
        description: '',
        type: 'texture',
        packs: [],
        tags: [],
        createdWith: { method: 'register', workbench: '' },
        bindings: [],
        relations: [{ type: 'depends', project: '01JE0000000000000000000000', name: 'A' }],
        appearance: {},
        publish: { uuidPerComponent: true }
      }
    })
  })

  it('包路径统一为正斜杠，项目根为 .', () => {
    const result = parseObject({
      packs: [
        { path: 'packs\\bp', kind: 'behavior' },
        { path: './', kind: 'resource' }
      ]
    })
    expect(isOk(result) && result.value.packs.map((p) => p.path)).toEqual(['packs/bp', '.'])
  })

  it('允许注释', () => {
    expect(parseWorkbench(`// 注释\n${JSON.stringify(minimal())}`).kind).toBe('ok')
  })

  it('推送设置的 UUID 快照统一为小写并排序，重置标记往返一致', () => {
    const A = 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA'
    const B = '11111111-1111-4111-8111-111111111111'
    const result = parseObject({
      publish: { uuidPerComponent: true, sourceUuids: [A, B, B], uuidsReset: true }
    })
    const publish = isOk(result) ? result.value.publish : null
    expect(publish).toEqual({
      uuidPerComponent: true,
      sourceUuids: [B, A.toLowerCase()],
      uuidsReset: true
    })
    if (!isOk(result)) return
    expect(parseWorkbench(serializeWorkbench(result.value))).toEqual(result)
    const off = { ...result.value, publish: { uuidPerComponent: true, sourceUuids: [] } }
    expect(JSON.parse(serializeWorkbench(off)).publish).toEqual({ uuidPerComponent: true })
  })
})

describe('parseWorkbench 校验', () => {
  it.each([
    ['不是 JSON', '{', 'invalid_json'],
    ['版本不是 1', JSON.stringify({ ...minimal(), version: 2 }), 'unsupported_version']
  ])('%s', (_, text, code) => {
    expect(parseWorkbench(text)).toMatchObject({ kind: 'invalid', code })
  })

  it.each([
    ['名称为空', { name: '  ' }, 'name'],
    ['名称过长', { name: 'a'.repeat(65) }, 'name'],
    ['简介过长', { description: '字'.repeat(501) }, 'description'],
    ['ID 不是 ULID', { id: 'abc' }, 'id'],
    ['类型未知', { type: 'skin' }, 'type'],
    ['缺少 packs', { packs: undefined }, 'packs'],
    ['包路径含 ..', { packs: [{ path: '../x', kind: 'behavior' }] }, 'packs[0].path'],
    ['包路径是绝对路径', { packs: [{ path: 'C:\\x', kind: 'behavior' }] }, 'packs[0].path'],
    ['包路径以 / 开头', { packs: [{ path: '/x', kind: 'behavior' }] }, 'packs[0].path'],
    ['包类型未知', { packs: [{ path: 'x', kind: 'skin' }] }, 'packs[0].kind'],
    [
      '包路径重复',
      {
        packs: [
          { path: 'a', kind: 'behavior' },
          { path: 'A/', kind: 'resource' }
        ]
      },
      'packs'
    ],
    [
      '包过多',
      { packs: Array.from({ length: 21 }, (_, i) => ({ path: `p${i}`, kind: 'behavior' })) },
      'packs'
    ],
    [
      '绑定过多',
      {
        bindings: Array.from({ length: 21 }, () => ({
          channel: 'pe',
          componentId: '1',
          accountKey: ''
        }))
      },
      'bindings'
    ],
    [
      '绑定渠道不是 pe',
      { bindings: [{ channel: 'pc', componentId: '1', accountKey: '' }] },
      'bindings[0].channel'
    ],
    ['创建方式未知', { createdWith: { method: 'magic' } }, 'createdWith.method'],
    ['标签不是字符串', { tags: [1] }, 'tags[0]'],
    ['owner 缺字段', { owner: { name: 'x' } }, 'owner.accountKey'],
    [
      'UUID 改写表不是 UUID',
      { bindings: [{ channel: 'pe', componentId: '1', accountKey: '', uuids: { a: 'b' } }] },
      'bindings[0].uuids'
    ],
    [
      '封面文件名越出 images',
      { appearance: { cover: { source: 'image', file: '../x.png' } } },
      'appearance.cover.file'
    ],
    ['背景不是图片文件名', { appearance: { background: 'a.exe' } }, 'appearance.background'],
    ['封面来源未知', { appearance: { cover: { source: 'web' } } }, 'appearance.cover'],
    ['UUID 快照不是数组', { publish: { sourceUuids: 'x' } }, 'publish.sourceUuids'],
    ['UUID 快照含非 UUID', { publish: { sourceUuids: ['x'] } }, 'publish.sourceUuids'],
    ['重置标记不是布尔值', { publish: { uuidsReset: 1 } }, 'publish.uuidsReset']
  ])('%s', (_, patch, field) => {
    const result = parseObject(patch)
    expect(result).toMatchObject({ kind: 'invalid', code: 'invalid_field' })
    expect(isOk(result) ? '' : result.message).toContain(`.mcwb/workbench.json 的 ${field} `)
  })
})
