import { join } from 'node:path'
import { isOk } from '@workbench/shared'
import { afterEach, describe, expect, it } from 'vitest'
import { readZip } from '../__fixtures__/read-zip'
import { makeTree, manifestText, type TempTree } from '../__fixtures__/temp-tree'
import { buildPackage, markAddons, UPLOAD_WORLD_ROOT, UPLOAD_WRAPPER } from './package'
import { planProjectUpload } from './upload-plan'

const BP = '11111111-1111-4111-8111-111111111111'
let tree: TempTree | null = null

afterEach(async () => {
  await tree?.cleanup()
  tree = null
})

/** 世界在项目根的标准地图：另带项目自己的说明与导出产物。 */
const WORLD_AT_ROOT = {
  '.mcwb/workbench.json': '{}',
  'level.dat': 'nbt',
  'levelname.txt': '空白地图',
  'db/CURRENT': 'x',
  'behavior_packs/bp/manifest.json': manifestText('data', BP),
  'behavior_packs/bp/entities/.gitkeep': '',
  'resource_packs/rp/textures/': '',
  'world_behavior_packs.json': JSON.stringify([{ pack_id: BP, version: [1, 0, 0] }]),
  'README.md': '# 说明',
  'docs/guide.txt': '文档',
  'builds/old.zip': 'zip'
}

const names = async (file: string) => [...(await readZip(file)).keys()].sort()

describe('buildPackage 与 planProjectUpload：世界类项目', () => {
  it('上传包只有一个顶层目录 world/，只放世界内容，空目录保留、占位文件跳过', async () => {
    tree = await makeTree(WORLD_AT_ROOT)
    const target = join(tree.root, 'out.zip')
    const result = await buildPackage({
      dir: tree.root,
      type: 'map',
      packs: [],
      uuids: {},
      target,
      hasWorld: true,
      layout: 'upload'
    })
    expect(isOk(result)).toBe(true)
    const entries = await names(target)
    expect(entries.every((name) => name.startsWith(`${UPLOAD_WORLD_ROOT}/`))).toBe(true)
    expect(entries).toContain('world/level.dat')
    expect(entries).toContain('world/db/CURRENT')
    expect(entries).toContain('world/behavior_packs/bp/entities/')
    expect(entries).toContain('world/resource_packs/rp/textures/')
    expect(entries.some((name) => /README|docs\/|builds\/|\.gitkeep|\.mcwb/.test(name))).toBe(false)
  })

  it('.mcworld 直接把项目根的世界文件放在压缩包根部', async () => {
    tree = await makeTree({
      'level.dat': 'nbt',
      'db/CURRENT': 'x',
      'README.md': '# doc'
    })
    const target = join(tree.root, 'out.mcworld')
    const result = await buildPackage({
      dir: tree.root,
      type: 'map',
      packs: [],
      uuids: {},
      target,
      hasWorld: true,
      layout: 'file'
    })
    expect(isOk(result)).toBe(true)
    expect(await names(target)).toEqual(['db/', 'db/CURRENT', 'level.dat'])
  })

  it('地图与联机大厅：世界启用的包都补上 type: Addon，虚拟树读取与 zip 字节一致', async () => {
    for (const type of ['map', 'lobby'] as const) {
      tree = await makeTree(WORLD_AT_ROOT)
      const target = join(tree.root, 'out.zip')
      const input = { dir: tree.root, packs: [], uuids: {}, target, hasWorld: true } as const
      await buildPackage({ ...input, type, layout: 'upload' })
      const list = (await readZip(target)).get('world/world_behavior_packs.json')
      expect(JSON.parse(list?.toString('utf8') ?? '[]')).toEqual([
        { pack_id: BP, version: [1, 0, 0], type: 'Addon' }
      ])

      const planned = await planProjectUpload({
        dir: tree.root,
        type,
        packs: [],
        hasWorld: true,
        layout: 'upload'
      })
      if (!isOk(planned)) throw new Error(planned.message)
      expect(planned.value.projectPathOf('world/level.dat')).toBe('level.dat')
      expect(planned.value.projectPathOf('world/behavior_packs/bp/manifest.json')).toBe(
        'behavior_packs/bp/manifest.json'
      )
      expect(planned.value.projectPathOf('world')).toBeNull()
      const virtualList = await planned.value
        .toPackageTree()
        .read('world/world_behavior_packs.json', 8192)
      expect(JSON.parse(Buffer.from(virtualList ?? []).toString('utf8'))).toEqual([
        { pack_id: BP, version: [1, 0, 0], type: 'Addon' }
      ])
      await tree.cleanup()
    }
    tree = null
  })

  it('材质包上传时资源包外再套一层文件夹，.mcaddon 不套；根部的包列表不放入', async () => {
    tree = await makeTree({
      'resource_pack/manifest.json': manifestText('resources', BP),
      'resource_pack/textures/a.png': 'png',
      'world_resource_packs.json': '[]'
    })
    const base = { dir: tree.root, type: 'texture', uuids: {} } as const
    const packs = [{ path: 'resource_pack', kind: 'resource' }] as const
    const upload = join(tree.root, 'up.zip')
    await buildPackage({ ...base, packs: [...packs], target: upload, layout: 'upload' })
    expect(await names(upload)).toEqual([
      `${UPLOAD_WRAPPER}/`,
      `${UPLOAD_WRAPPER}/resource_pack/`,
      `${UPLOAD_WRAPPER}/resource_pack/manifest.json`,
      `${UPLOAD_WRAPPER}/resource_pack/textures/`,
      `${UPLOAD_WRAPPER}/resource_pack/textures/a.png`
    ])
    const planned = await planProjectUpload({
      dir: tree.root,
      type: 'texture',
      packs: [...packs],
      layout: 'upload'
    })
    expect(isOk(planned) && planned.value.projectPathOf('pack/resource_pack/manifest.json')).toBe(
      'resource_pack/manifest.json'
    )
    const file = join(tree.root, 'out.mcaddon')
    await buildPackage({ ...base, packs: [...packs], target: file, layout: 'file' })
    expect((await names(file))[0]).toBe('resource_pack/')
  })

  it('没有世界时拒绝打包', async () => {
    tree = await makeTree({ 'behavior_pack/manifest.json': manifestText('data', BP) })
    const result = await buildPackage({
      dir: tree.root,
      type: 'map',
      packs: [{ path: 'behavior_pack', kind: 'behavior' }],
      uuids: {},
      target: join(tree.root, 'out.zip'),
      hasWorld: false
    })
    expect(result).toMatchObject({ kind: 'invalid', code: 'no_world' })
  })
})

describe('markAddons', () => {
  it('只给缺少 type 的项补上，已有的保留；不是数组时原样返回', () => {
    const text = JSON.stringify([{ pack_id: 'a' }, { pack_id: 'b', type: 'Other' }])
    expect(JSON.parse(markAddons(text))).toEqual([
      { pack_id: 'a', type: 'Addon' },
      { pack_id: 'b', type: 'Other' }
    ])
    expect(markAddons('{"a":1}')).toBe('{"a":1}')
    expect(markAddons('不是 JSON')).toBe('不是 JSON')
  })
})
