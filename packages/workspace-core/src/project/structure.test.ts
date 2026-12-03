import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { makeTree, manifestText, type TempTree } from '../__fixtures__/temp-tree'
import { serializeWorkbench, workbenchDefaults } from '../config/workbench'
import { createNodeFileSystem } from './node-file-system'
import {
  hasStandardWorld,
  loadBedrockProject,
  resolveContentRoot,
  scanProjectPacks
} from './structure'

const U1 = 'aaaaaaaa-0000-4000-8000-000000000001'
const U2 = 'aaaaaaaa-0000-4000-8000-000000000002'
const U3 = 'aaaaaaaa-0000-4000-8000-000000000003'
const U4 = 'aaaaaaaa-0000-4000-8000-000000000004'

const fs = createNodeFileSystem()
let tree: TempTree | null = null

afterEach(async () => {
  await tree?.cleanup()
  tree = null
})

describe('loadBedrockProject', () => {
  it('识别多包平铺与多包分组目录，同时忽略文档/备份/构建目录及非基岩版 manifest', async () => {
    tree = await makeTree({
      'packs/core_bp/manifest.json': manifestText('data', U1, '核心行为'),
      'packs/core_bp/entities/': '',
      'packs/core_rp/manifest.json': manifestText('resources', U2, '核心资源'),
      'packs/core_rp/textures/': '',
      'development_behavior_packs/extra_bp/manifest.json': manifestText('script', U3, '扩展脚本'),
      'docs/promo/manifest.json': JSON.stringify({ name: 'promo', icons: [] }),
      'backup/old_bp/manifest.json': manifestText('data', U4, '旧备份'),
      'builds/out_bp/manifest.json': manifestText('data', U4, '导出产物'),
      'misc/config/manifest.json': JSON.stringify({ files: ['a.png'] })
    })
    const res = await loadBedrockProject(tree.root, fs)
    expect(res).toMatchObject({ kind: 'packs', family: 'packs', type: 'addon', world: null })
    expect(res.packs.map((p) => [p.path, p.kind, p.name, p.folders])).toEqual([
      [
        'development_behavior_packs/extra_bp',
        'behavior',
        '扩展脚本',
        { entities: false, textures: false, shader: false }
      ],
      ['packs/core_bp', 'behavior', '核心行为', { entities: true, textures: false, shader: false }],
      ['packs/core_rp', 'resource', '核心资源', { entities: false, textures: true, shader: false }]
    ])
    expect(res.diagnostics).toEqual([])
  })

  it('只认根目录唯一标准世界，关联包列表并对空 header.name 用目录名兜底', async () => {
    const namelessV1 = JSON.stringify({
      format_version: 1,
      header: { uuid: U2, version: [0, 0, 1] },
      modules: [{ type: 'data', uuid: 'bbbbbbbb-0000-4000-8000-000000000002', version: [0, 0, 1] }]
    })
    tree = await makeTree({
      'level.dat': '',
      'level.dat_old': '',
      'db/': '',
      'levelname.txt': '标准大厅世界\n第二行忽略',
      'world_icon.jpeg': '',
      'behavior_packs/bp_a/manifest.json': manifestText('data', U1, '行为A'),
      'behavior_packs/bp_nameless/manifest.json': namelessV1,
      'resource_packs/rp_a/manifest.json': manifestText('resources', U3, '资源A'),
      'world_behavior_packs.json': JSON.stringify([
        { pack_id: U1, type: 'Addon', version: [1, 0, 0] }
      ]),
      'world_resource_packs.json': JSON.stringify([
        { pack_id: U3, type: 'Addon', version: [1, 0, 0] }
      ])
    })
    const res = await loadBedrockProject(tree.root, fs, {
      authority: { source: 'platform', type: 'lobby' }
    })
    expect(res).toMatchObject({
      kind: 'packs',
      family: 'world',
      type: 'lobby',
      authority: 'platform',
      world: { levelName: '标准大厅世界', hasLevelDatOld: true, hasIcon: true }
    })
    expect(
      res.packs.map((p) => ({
        path: p.path,
        name: p.name,
        inWorldContainer: p.inWorldContainer,
        inPackList: p.inPackList
      }))
    ).toEqual([
      { path: 'behavior_packs/bp_a', name: '行为A', inWorldContainer: true, inPackList: true },
      {
        path: 'behavior_packs/bp_nameless',
        name: 'bp_nameless',
        inWorldContainer: true,
        inPackList: false
      },
      { path: 'resource_packs/rp_a', name: '资源A', inWorldContainer: true, inPackList: true }
    ])
  })

  it('包在根目录时识别为材质包，路径为 .；跳过皮肤包并说明', async () => {
    tree = await makeTree({ 'manifest.json': manifestText('resources', U1) })
    const rootRp = await loadBedrockProject(tree.root, fs)
    expect(rootRp).toMatchObject({ kind: 'packs', type: 'texture' })
    expect(rootRp.packs.map((p) => p.path)).toEqual(['.'])
    await tree.cleanup()

    tree = await makeTree({
      'skin/manifest.json': manifestText('skin_pack', U1),
      'rp/manifest.json': manifestText('resources', U2)
    })
    const withSkin = await loadBedrockProject(tree.root, fs)
    expect(withSkin).toMatchObject({ kind: 'packs', type: 'texture' })
    expect(withSkin.diagnostics.some((d) => d.code === 'pack_skipped')).toBe(true)
  })

  it('非世界附加包含 world_*_packs.json 与 world_icon.jpeg 时仍识别为附加包', async () => {
    tree = await makeTree({
      'mod_bp/manifest.json': manifestText('data', U1, 'BP'),
      'mod_rp/manifest.json': manifestText('resources', U2, 'RP'),
      'world_behavior_packs.json': '[]',
      'world_resource_packs.json': '[]',
      'world_icon.jpeg': ''
    })
    const res = await loadBedrockProject(tree.root, fs)
    expect(res).toMatchObject({ family: 'packs', type: 'addon', world: null })
  })

  it('识别 MC Studio 作品并保留 work.mcscfg 元数据，不支持的皮肤作品返回 type: null', async () => {
    tree = await makeTree({
      'work.mcscfg': JSON.stringify({ UID: 'u1', Name: '示例作品', Type: 7, Language: 0 }),
      'bp/manifest.json': manifestText('data', U1, 'BP'),
      'rp/manifest.json': manifestText('resources', U2, 'RP')
    })
    const mcs = await loadBedrockProject(tree.root, fs)
    expect(mcs).toMatchObject({
      kind: 'mcstudio',
      type: 'addon',
      authority: 'mcstudio',
      markers: { mcstudio: { uid: 'u1', name: '示例作品', typeName: 'AddOn' } }
    })
    expect(mcs.packs).toHaveLength(2)
    await tree.cleanup()

    tree = await makeTree({ 'work.mcscfg': '{"Type": 5, "Language": 0}' })
    const skin = await loadBedrockProject(tree.root, fs)
    expect(skin).toMatchObject({ kind: 'mcstudio', type: null })
    expect(skin.diagnostics.some((d) => d.code === 'mcstudio_unsupported')).toBe(true)
  })

  it('识别已有 .mcwb/workbench.json、无效标记回退、遗留根 workbench.json 与空目录', async () => {
    const marker = serializeWorkbench({
      version: 1,
      id: '01JD7Q2V9K6Q3W8Y5N4M2R1T0S',
      name: '示例',
      description: '',
      type: 'addon',
      packs: [
        { path: 'bp', kind: 'behavior' },
        { path: 'missing_pack', kind: 'resource' }
      ],
      tags: [],
      createdWith: { method: 'template', workbench: '0.1.0' },
      bindings: [],
      ...workbenchDefaults()
    })
    tree = await makeTree({
      '.mcwb/workbench.json': marker,
      'bp/manifest.json': manifestText('data', U1, 'BP'),
      'rp/manifest.json': manifestText('resources', U2, 'RP')
    })
    const existing = await loadBedrockProject(tree.root, fs)
    expect(existing.kind).toBe('workbench')
    expect(existing.packs.map((p) => p.path)).toEqual(['bp'])
    expect(existing.diagnostics.some((d) => d.code === 'pack_missing')).toBe(true)
    expect(existing.diagnostics.some((d) => d.code === 'pack_unregistered')).toBe(true)
    await tree.cleanup()

    tree = await makeTree({
      '.mcwb/workbench.json': '{"version": 9}',
      'workbench.json': '{"version": 1}',
      'bp/manifest.json': manifestText('data', U1, 'BP')
    })
    const fallback = await loadBedrockProject(tree.root, fs)
    expect(fallback).toMatchObject({ kind: 'packs', type: 'addon', markers: { workbench: null } })
    expect(fallback.diagnostics.some((d) => d.code === 'marker_invalid')).toBe(true)
    await tree.cleanup()

    tree = await makeTree({ 'readme.txt': 'x' })
    expect((await loadBedrockProject(tree.root, fs)).kind).toBe('none')
    expect((await loadBedrockProject(`${tree.root}/nope`, fs)).kind).toBe('none')
  })

  it('超过 20 个包时记录 pack_limit_exceeded 警告', async () => {
    const files: Record<string, string> = {}
    for (let i = 0; i < 21; i++) {
      const hex = String(i + 1).padStart(12, '0')
      files[`pack_${String(i).padStart(2, '0')}/manifest.json`] = manifestText(
        'data',
        `aaaaaaaa-0000-4000-8000-${hex}`,
        `包${i}`
      )
    }
    tree = await makeTree(files)
    const res = await loadBedrockProject(tree.root, fs)
    expect(res.packs).toHaveLength(21)
    expect(res.diagnostics.some((d) => d.code === 'pack_limit_exceeded')).toBe(true)
  })
})

describe('resolveContentRoot', () => {
  it('单包顶层目录不剥壳，保留包目录名', async () => {
    tree = await makeTree({
      'my_rp/manifest.json': manifestText('resources', U1, '我的资源包'),
      'my_rp/textures/a.png': ''
    })
    expect(await resolveContentRoot(tree.root, fs)).toBe(tree.root)
  })

  it('材质包上传壳 pack/<rp> 只剥外层 pack/，保留 <rp>/', async () => {
    tree = await makeTree({
      'pack/my_rp/manifest.json': manifestText('resources', U1, '我的资源包')
    })
    expect(await resolveContentRoot(tree.root, fs)).toBe(join(tree.root, 'pack'))
  })

  it('唯一顶层世界目录（含 __MACOSX 噪音）剥壳落回世界根', async () => {
    tree = await makeTree({
      '__MACOSX/world/._level.dat': '',
      'world/level.dat': '',
      'world/db/': ''
    })
    expect((await resolveContentRoot(tree.root, fs)).endsWith('world')).toBe(true)
  })

  it('多层纯包装壳剥离到实际多包目录', async () => {
    tree = await makeTree({
      'release/addon_v1/bp/manifest.json': manifestText('data', U1),
      'release/addon_v1/rp/manifest.json': manifestText('resources', U2)
    })
    expect((await resolveContentRoot(tree.root, fs)).endsWith('addon_v1')).toBe(true)
  })
})

describe('hasStandardWorld 与 scanProjectPacks', () => {
  it('只认根目录同时存在 level.dat 与 db/；重新扫描忽略 .mcwb 标记', async () => {
    tree = await makeTree({
      '.mcwb/workbench.json': '{}',
      'level.dat': '',
      'db/': '',
      'behavior_packs/one/manifest.json': manifestText('data', U1),
      'behavior_packs/two/manifest.json': manifestText('data', U2)
    })
    expect(await hasStandardWorld(tree.root, fs)).toBe(true)
    expect(await hasStandardWorld(join(tree.root, 'behavior_packs'), fs)).toBe(false)
    const scanned = await scanProjectPacks(tree.root, fs)
    expect(scanned.hasWorld).toBe(true)
    expect(scanned.packs.map((p) => p.path)).toEqual(['behavior_packs/one', 'behavior_packs/two'])
  })
})
