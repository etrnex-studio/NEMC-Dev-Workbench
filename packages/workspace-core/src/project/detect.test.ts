import { afterEach, describe, expect, it } from 'vitest'
import { manifestText, makeTree, type TempTree } from '../__fixtures__/temp-tree'
import { serializeWorkbench, workbenchDefaults } from '../config/workbench'
import { detectProject, findWorld, scanPacks } from './detect'
import { createNodeFileSystem } from './node-file-system'

const BP = 'aaaaaaaa-0000-0000-0000-000000000001'
const RP = 'aaaaaaaa-0000-0000-0000-000000000002'
const fs = createNodeFileSystem()
let tree: TempTree | null = null

async function detect(files: Record<string, string>) {
  tree = await makeTree(files)
  return detectProject(tree.root, fs)
}

afterEach(async () => {
  await tree?.cleanup()
  tree = null
})

describe('detectProject', () => {
  it('行为包加资源包识别为附加包，按 manifest 而不是目录名判断', async () => {
    const result = await detect({
      'scripts_only/manifest.json': manifestText('script', BP, '脚本包'),
      'textures/manifest.json': manifestText('resources', RP),
      'textures/textures/a.png': ''
    })
    expect(result).toMatchObject({ kind: 'packs', type: 'addon', hasWorld: false, reason: null })
    expect(result.packs).toEqual([
      { path: 'scripts_only', kind: 'behavior', name: '脚本包', uuid: BP, version: [1, 0, 0] },
      { path: 'textures', kind: 'resource', name: 'pack', uuid: RP, version: [1, 0, 0] }
    ])
  })

  it('只有资源包时识别为材质包；包在根目录时路径为 .', async () => {
    const result = await detect({ 'manifest.json': manifestText('resources', RP) })
    expect(result).toMatchObject({ kind: 'packs', type: 'texture' })
    expect(result.packs.map((p) => p.path)).toEqual(['.'])
  })

  it('有 level.dat 与 db/ 时识别为地图，并进入 behavior_packs/ 一层', async () => {
    const result = await detect({
      'level.dat': '',
      'db/': '',
      'behavior_packs/farm/manifest.json': manifestText('data', BP),
      'resource_packs/farm/manifest.json': manifestText('resources', RP)
    })
    expect(result).toMatchObject({ kind: 'packs', type: 'map', hasWorld: true, world: '.' })
    expect(result.packs.map((p) => p.path)).toEqual(['behavior_packs/farm', 'resource_packs/farm'])
  })

  it('世界在 world/ 下时记下世界目录，并识别世界里的包', async () => {
    const result = await detect({
      'world/level.dat': '',
      'world/db/': '',
      'world/behavior_packs/a/manifest.json': manifestText('data', BP),
      'world/behavior_packs/b/manifest.json': manifestText('data', RP)
    })
    expect(result).toMatchObject({ type: 'map', world: 'world' })
    expect(result.packs.map((p) => p.path)).toEqual([
      'world/behavior_packs/a',
      'world/behavior_packs/b'
    ])
  })

  it('跳过皮肤包并在 reason 中说明', async () => {
    const result = await detect({
      'skin/manifest.json': manifestText('skin_pack', BP),
      'rp/manifest.json': manifestText('resources', RP)
    })
    expect(result).toMatchObject({ kind: 'packs', type: 'texture' })
    expect(result.reason).toContain('skin 是皮肤包')
  })

  it('有 .mcwb/workbench.json 时按其中的 packs 并核对 manifest', async () => {
    const marker = serializeWorkbench({
      version: 1,
      id: '01JD7Q2V9K6Q3W8Y5N4M2R1T0S',
      name: '项目',
      description: '',
      type: 'addon',
      packs: [
        { path: 'behavior_pack', kind: 'behavior' },
        { path: 'missing_pack', kind: 'resource' }
      ],
      tags: [],
      createdWith: { method: 'template', workbench: '0.1.0' },
      bindings: [],
      ...workbenchDefaults()
    })
    const result = await detect({
      '.mcwb/workbench.json': marker,
      'behavior_pack/manifest.json': manifestText('data', BP),
      'other/manifest.json': manifestText('resources', RP)
    })
    expect(result).toMatchObject({ kind: 'workbench', type: 'addon' })
    expect(result.workbench?.name).toBe('项目')
    expect(result.packs.map((p) => p.path)).toEqual(['behavior_pack'])
    expect(result.reason).toContain('missing_pack 缺少 manifest.json')
  })

  it('.mcwb/workbench.json 无法解析时退回按 manifest 识别', async () => {
    const result = await detect({
      '.mcwb/workbench.json': '{"version": 9}',
      'bp/manifest.json': manifestText('data', BP)
    })
    expect(result).toMatchObject({ kind: 'packs', type: 'addon', workbench: null })
    expect(result.reason).toContain('workbench.json 无法使用')
  })

  it('有 work.mcscfg 时识别为 MC Studio 作品', async () => {
    const result = await detect({
      'work.mcscfg': '{"UID": "abc", "Type": 9, "Language": 0}',
      'resource_pack/manifest.json': manifestText('resources', RP)
    })
    expect(result).toMatchObject({ kind: 'mcstudio', type: 'texture', reason: null })
    expect(result.packs).toHaveLength(1)
  })

  it('MC Studio 的皮肤作品类型为空并说明原因', async () => {
    const result = await detect({ 'work.mcscfg': '{"Type": 5, "Language": 0}' })
    expect(result).toMatchObject({ kind: 'mcstudio', type: null })
    expect(result.reason).toContain('皮肤')
  })

  it('什么都没有时为 none', async () => {
    const result = await detect({ 'readme.txt': 'x', 'src/a.txt': 'y' })
    expect(result).toMatchObject({ kind: 'none', type: null, packs: [] })
    expect(result.reason).toBeTruthy()
  })

  it('目录不存在时为 none', async () => {
    tree = await makeTree()
    const result = await detectProject(`${tree.root}/nope`, fs)
    expect(result).toMatchObject({ kind: 'none', reason: '目录不存在或无法读取' })
  })
})

describe('findWorld 与 scanPacks', () => {
  it('不看标记重新识别全部包；世界目录为根目录、world/ 或 null', async () => {
    tree = await makeTree({
      '.mcwb/workbench.json': '{}',
      'level.dat': '',
      'db/': '',
      'behavior_packs/one/manifest.json': manifestText('data', BP),
      'behavior_packs/two/manifest.json': manifestText('data', RP)
    })
    expect(await findWorld(tree.root, fs)).toBe('.')
    const scanned = await scanPacks(tree.root, fs)
    expect(scanned.packs.map((p) => p.path)).toEqual(['behavior_packs/one', 'behavior_packs/two'])
    expect(await findWorld(`${tree.root}/behavior_packs`, fs)).toBeNull()
  })
})
