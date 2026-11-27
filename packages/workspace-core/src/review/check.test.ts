import { describe, expect, it } from 'vitest'
import { manifest, memoryTree } from './__fixtures__/memory-tree'
import { firstFailing, reviewPackage, sortFindings } from './check'
import { finding, type ReviewFinding } from './finding'

const BP = '00000000-0000-4000-8000-0000000000b1'
const RP = '00000000-0000-4000-8000-0000000000a1'

const rules = (findings: readonly ReviewFinding[]) => findings.map((f) => f.rule).sort()

const pick = (findings: readonly ReviewFinding[], rule: string) =>
  findings.filter((f) => f.rule === rule).map((f) => ({ file: f.file, params: f.params }))

/** 附加包的上传包：行为包与资源包都齐全。 */
const cleanAddon = {
  'behavior_pack/manifest.json': manifest('data', { uuid: BP }),
  'behavior_pack/entities/': '',
  'behavior_pack/scripts/__init__.py': '',
  'behavior_pack/scripts/modMain.py': 'x = 1\n',
  'resource_pack/manifest.json': manifest('resources', { uuid: RP }),
  'resource_pack/textures/': ''
}

describe('reviewPackage：附加包', () => {
  it('结构齐全时没有发现问题，按类型文件夹识别出包，并列出脚本与导入根', async () => {
    const review = await reviewPackage(memoryTree(cleanAddon), 'addon')
    expect(review.findings).toEqual([])
    expect(review.recognized).toEqual({ behavior: 1, resource: 1, world: false })
    expect(review.scripts).toEqual([
      'behavior_pack/scripts/__init__.py',
      'behavior_pack/scripts/modMain.py'
    ])
    expect(review.scope.roots).toEqual(['behavior_pack', 'resource_pack'])
  })

  it('archive 与 packs：非 ASCII 名称、.mcp、缺类型文件夹、根目录的文件、无法识别的文件夹', async () => {
    const tree = memoryTree({
      'README.md': '#',
      'behavior_pack/manifest.json': manifest('data'),
      'behavior_pack/scripts/模块.py': '',
      'behavior_pack/scripts/a.mcp': '',
      'resource_pack/manifest.json': manifest('resources'),
      'resource_pack/entities/': '',
      'resource_pack/resource_pack/': '',
      'docs/': ''
    })
    const { findings } = await reviewPackage(tree, 'addon')
    expect(rules(findings.filter((f) => f.stage === 'archive' || f.stage === 'packs'))).toEqual([
      'mcp-file',
      'name-non-ascii',
      'resource-has-entities',
      'resource-pack-folder',
      'root-extra-files',
      'type-folder-missing',
      'type-folder-missing',
      'unrecognized-folder'
    ])
    expect(pick(findings, 'type-folder-missing').map((f) => f.params)).toEqual([
      { pack: 'behavior_pack', kind: 'behavior', folder: 'entities' },
      { pack: 'resource_pack', kind: 'resource', folder: 'textures' }
    ])
    expect(pick(findings, 'root-extra-files')).toEqual([
      { file: 'README.md', params: { name: 'README.md' } }
    ])
    // 资源包里有 entities/，平台会把它当成行为包
    const recognized = (await reviewPackage(tree, 'addon')).recognized
    expect(recognized).toEqual({ behavior: 1, resource: 0, world: false })
  })

  it('识别计数与类型文件夹的规则一致：报了缺少某类型文件夹的包不计入这个类型', async () => {
    const folderSets = [[], ['entities'], ['textures'], ['shader'], ['entities', 'textures']]
    for (const declared of ['data', 'resources'] as const) {
      for (const folders of folderSets) {
        const files: Record<string, string> = { 'p/manifest.json': manifest(declared) }
        for (const folder of folders) files[`p/${folder}/`] = ''
        const { recognized, findings } = await reviewPackage(memoryTree(files), 'addon')
        const missing = findings.filter((f) => f.rule === 'type-folder-missing')
        for (const f of missing) {
          const kind = f.params['kind'] as 'behavior' | 'resource'
          expect(recognized[kind], `${declared} ${folders.join(',')}`).toBe(0)
        }
        const counted = recognized.behavior + recognized.resource
        expect(counted, `${declared} ${folders.join(',')}`).toBe(folders.length ? 1 : 0)
      }
    }
  })

  it('缺 entities/ 而有 textures/ 的行为包按资源包计数（平台的识别方式）', async () => {
    const tree = memoryTree({
      'behavior_pack/manifest.json': manifest('data'),
      'behavior_pack/textures/': '',
      'resource_pack/manifest.json': manifest('resources')
    })
    const { recognized, findings } = await reviewPackage(tree, 'addon')
    expect(recognized).toEqual({ behavior: 0, resource: 1, world: false })
    expect(pick(findings, 'type-folder-missing').map((f) => f.params)).toEqual([
      { pack: 'behavior_pack', kind: 'behavior', folder: 'entities' },
      { pack: 'resource_pack', kind: 'resource', folder: 'textures' }
    ])
  })

  it('structure 与 manifest：level.dat、structures 层数、缺 manifest、引擎版本、块注释', async () => {
    const tree = memoryTree({
      'behavior_pack/entities/': '',
      'behavior_pack/structures/a/b/c.mcstructure': '',
      'behavior_pack/structures/a/ok.mcstructure': '',
      'behavior_pack/level.dat': '',
      'resource_pack/manifest.json': `/* c */${manifest('resources', { minEngine: [1, 16, 0] })}`,
      'resource_pack/textures/': '',
      'extra_pack/manifest.json': manifest('data', { minEngine: null }),
      'extra_pack/entities/': ''
    })
    const { findings } = await reviewPackage(tree, 'addon')
    expect(pick(findings, 'addon-has-level')).toEqual([
      { file: 'behavior_pack/level.dat', params: {} }
    ])
    expect(pick(findings, 'structures-depth')).toEqual([
      { file: 'behavior_pack/structures/a/b/c.mcstructure', params: { depth: 3 } }
    ])
    expect(pick(findings, 'manifest-missing')).toEqual([
      { file: 'behavior_pack', params: { pack: 'behavior_pack' } }
    ])
    expect(pick(findings, 'manifest-encoding').map((f) => f.params)).toEqual([
      { pack: 'resource_pack', problem: 'comment' }
    ])
    expect(pick(findings, 'min-engine-version').map((f) => f.params)).toEqual([
      { pack: 'extra_pack', version: '' },
      { pack: 'resource_pack', version: '1.16.0' }
    ])
  })

  it('json：解码失败同时报无效，解析失败的位置，严格解析不接受的写法，xx:数字 形式的键', async () => {
    const tree = memoryTree({
      ...cleanAddon,
      'resource_pack/a.json': new Uint8Array([0x90, 0x1d, 0x00, 0x01, 0x7b, 0x7d]),
      'resource_pack/b.json': '{\n  "a": 1\n  "b": 2\n}',
      'resource_pack/c.json': '{ "minecraft:5": 1, "ok": [1, 2,], // x\n }',
      'resource_pack/d.json': '{\n /* x */ "a": "b:1" }',
      'resource_pack/e.json': '{ "a": [1, 2,] }',
      'resource_pack/f.json': '﻿{ "a": 1 }'
    })
    const { findings } = await reviewPackage(tree, 'addon')
    expect(pick(findings, 'json-encoding')).toEqual([{ file: 'resource_pack/a.json', params: {} }])
    const parse = findings.filter((f) => f.rule === 'json-parse')
    expect(parse.map((f) => [f.file, f.line, f.severity, f.params['message'] === ''])).toEqual([
      ['resource_pack/a.json', null, 'error', true],
      ['resource_pack/b.json', 3, 'error', false]
    ])
    const nonstandard = findings.filter((f) => f.rule === 'json-nonstandard')
    expect(nonstandard.map((f) => [f.file, f.line, f.params['problem'], f.severity])).toEqual([
      ['resource_pack/c.json', 1, 'comment', 'warning'],
      ['resource_pack/d.json', 2, 'comment', 'warning'],
      ['resource_pack/e.json', null, 'trailing-comma', 'warning'],
      ['resource_pack/f.json', 1, 'bom', 'warning']
    ])
    expect(pick(findings, 'json-numeric-key')).toEqual([
      { file: 'resource_pack/c.json', params: { key: 'minecraft:5' } }
    ])
  })
})

/** 最小的 Ogg Vorbis 文件头：一页一段，标识头里的标称码率为 nominal。 */
function oggHead(nominal: number): Uint8Array {
  const bytes = new Uint8Array(27 + 1 + 30)
  bytes.set([0x4f, 0x67, 0x67, 0x53])
  bytes[26] = 1
  bytes[27] = 30
  const packet = bytes.subarray(28)
  packet.set([1, ...new TextEncoder().encode('vorbis')])
  new DataView(packet.buffer, packet.byteOffset).setInt32(20, nominal, true)
  return bytes
}

/** 最小的 PNG 文件头（签名与 IHDR 的宽高）。 */
function pngHead(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24)
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])
  bytes.set(new TextEncoder().encode('IHDR'), 12)
  const view = new DataView(bytes.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return bytes
}

describe('reviewPackage：content 与 python 阶段中不需要 Python 的部分', () => {
  it('渲染控制器、音效、位图字体、SAPI、编辑器残留与脚本名中的连续字符', async () => {
    const player = { 'minecraft:client_entity': { description: { render_controllers: ['a'] } } }
    const tree = memoryTree({
      ...cleanAddon,
      'behavior_pack/manifest.json': JSON.stringify({
        header: { uuid: BP, version: [1, 0, 0], min_engine_version: [1, 18, 0] },
        modules: [{ type: 'script', language: 'javascript', entry: 'scripts/main.js' }],
        dependencies: [{ module_name: '@minecraft/server', version: '1.0.0' }]
      }),
      'behavior_pack/scripts/main.js': '',
      'behavior_pack/scripts/aaaaaaa.py': '',
      'resource_pack/entity/player.entity.json': JSON.stringify(player),
      'resource_pack/sounds/a.wav': '',
      'resource_pack/sounds/b.ogg': oggHead(160_000),
      'resource_pack/sounds/c.ogg': oggHead(96_000),
      'resource_pack/font/glyph_E0.png': pngHead(128, 128),
      'resource_pack/font/glyph_E1.png': pngHead(256, 256),
      'resource_pack/studio.json': '{}'
    })
    const { findings } = await reviewPackage(tree, 'addon')
    expect(pick(findings, 'player-render-controllers').map((f) => f.params)).toEqual([{ count: 1 }])
    expect(pick(findings, 'audio-not-ogg').map((f) => f.params)).toEqual([{ ext: 'wav' }])
    expect(pick(findings, 'ogg-bitrate')).toEqual([
      { file: 'resource_pack/sounds/b.ogg', params: { kbps: 160 } }
    ])
    expect(pick(findings, 'glyph-size').map((f) => f.params)).toEqual([{ width: 128, height: 128 }])
    expect(pick(findings, 'sapi').map((f) => f.params)).toEqual([
      { what: 'module', name: 'scripts/main.js' },
      { what: 'dependency', name: '@minecraft/server' },
      { what: 'js', name: 'main.js' }
    ])
    expect(pick(findings, 'editor-leftover').map((f) => f.params)).toEqual([
      { name: 'studio.json' }
    ])
    expect(pick(findings, 'repeated-chars')).toEqual([
      {
        file: 'behavior_pack/scripts/aaaaaaa.py',
        params: { name: 'aaaaaaa', kind: 'file' }
      }
    ])
  })
})

describe('reviewPackage：世界与材质包', () => {
  const packList = (uuid: string, extra: Record<string, unknown> = {}) =>
    JSON.stringify([{ pack_id: uuid, version: [1, 0, 0], type: 'Addon', ...extra }])

  it('世界：顶层文件夹、缺少的文件、读不出的 level.dat、包列表与包不一致', async () => {
    const tree = memoryTree({
      'world/level.dat': 'not nbt',
      'world/behavior_packs/bp/manifest.json': manifest('data', { uuid: BP, version: [1, 0, 1] }),
      'world/behavior_packs/bp/entities/': '',
      'world/resource_packs/rp/manifest.json': manifest('resources', { uuid: RP }),
      'world/resource_packs/rp/textures/': '',
      'world/world_behavior_packs.json': packList(BP),
      'world/world_resource_packs.json': packList('ffffffff-0000-4000-8000-000000000000'),
      'extra/': ''
    })
    const { findings, recognized } = await reviewPackage(tree, 'lobby')
    expect(recognized).toEqual({ behavior: 1, resource: 1, world: true })
    expect(pick(findings, 'world-root').map((f) => f.params)).toEqual([{ count: 2 }])
    const missing = findings.filter((f) => f.rule === 'world-file-missing')
    expect(missing.map((f) => [f.params['name'], f.code])).toEqual([
      ['level.dat_old', 6],
      ['levelname.txt', 6],
      ['db', 6]
    ])
    expect(pick(findings, 'level-dat-unreadable')).toEqual([
      { file: 'world/level.dat', params: {} }
    ])
    expect(pick(findings, 'pack-list-mismatch').map((f) => f.params)).toEqual([
      { list: 'world_behavior_packs.json', uuid: BP, problem: 'version' },
      { list: 'world_resource_packs.json', uuid: RP, problem: 'missing' },
      {
        list: 'world_resource_packs.json',
        uuid: 'ffffffff-0000-4000-8000-000000000000',
        problem: 'unknown'
      }
    ])
  })

  it('没有世界时缺少的 level.dat 对应错误码 30', async () => {
    const { findings } = await reviewPackage(memoryTree({ 'a/': '', 'b/': '' }), 'map')
    const levelDat = findings.find((f) => f.params['name'] === 'level.dat')
    expect(levelDat?.code).toBe(30)
  })

  it('材质包：外层文件夹里的包与文件', async () => {
    const tree = memoryTree({
      'pack/resource_pack/manifest.json': manifest('resources'),
      'pack/resource_pack/textures/': '',
      'pack/notes.txt': ''
    })
    const { findings, recognized } = await reviewPackage(tree, 'texture')
    expect(recognized).toEqual({ behavior: 0, resource: 1, world: false })
    expect(pick(findings, 'root-extra-files')).toEqual([
      { file: 'pack/notes.txt', params: { name: 'notes.txt' } }
    ])
  })
})

describe('结果的排序与第一个失败的阶段', () => {
  it('按阶段排序；只有错误才算失败', () => {
    const python = finding('syntax', { file: 'a.py' })
    const warn = finding('mcp-file', { file: 'a.mcp' })
    expect(sortFindings([python, warn]).map((f) => f.stage)).toEqual(['archive', 'python'])
    expect(firstFailing([warn])).toBeNull()
    expect(firstFailing([warn, python])).toBe('python')
  })
})
