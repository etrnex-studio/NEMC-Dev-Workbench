import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isOk } from '@workbench/shared'
import { afterEach, describe, expect, it } from 'vitest'
import { readZip } from '../__fixtures__/read-zip'
import { makeTree, manifestText, type TempTree } from '../__fixtures__/temp-tree'
import { readManifest } from '../manifest/manifest'
import { buildPackage } from './package'
import { planUuidMap, sameUuids, sourceUuidsOf } from './uuid-map'

const BP = '11111111-1111-4111-8111-111111111111'
const RP = '22222222-2222-4222-8222-222222222222'
let tree: TempTree | null = null

afterEach(async () => {
  await tree?.cleanup()
  tree = null
})

describe('buildPackage', () => {
  it('附加包：各包按相对路径放入，空目录保留，工作台与仓库文件跳过', async () => {
    tree = await makeTree({
      '.mcwb/workbench.json': '{}',
      '.git/HEAD': 'ref',
      '.gitignore': 'x',
      'behavior_packs/farm/manifest.json': manifestText('data', BP),
      'behavior_packs/farm/entities/': '',
      'resource_pack/manifest.json': manifestText('resources', RP),
      'resource_pack/textures/中文.png': 'png',
      'notes.txt': '不属于包'
    })
    const target = join(tree.root, 'out.mcaddon')
    const result = await buildPackage({
      dir: tree.root,
      type: 'addon',
      packs: [
        { path: 'behavior_packs/farm', kind: 'behavior' },
        { path: 'resource_pack', kind: 'resource' }
      ],
      uuids: {},
      target
    })
    expect(isOk(result) && result.value.files).toBe(3)
    expect([...(await readZip(target)).keys()].sort()).toEqual([
      'behavior_packs/',
      'behavior_packs/farm/',
      'behavior_packs/farm/entities/',
      'behavior_packs/farm/manifest.json',
      'resource_pack/',
      'resource_pack/manifest.json',
      'resource_pack/textures/',
      'resource_pack/textures/中文.png'
    ])
  })

  it('按改写表改写副本中的 UUID，源文件不变', async () => {
    tree = await makeTree({ 'bp/manifest.json': manifestText('data', BP) })
    const source = readManifest(await readFile(join(tree.root, 'bp/manifest.json'), 'utf8'))
    const { map } = planUuidMap(source ? [source] : [], {})
    const target = join(tree.root, 'out.zip')
    await buildPackage({
      dir: tree.root,
      type: 'addon',
      packs: [{ path: 'bp', kind: 'behavior' }],
      uuids: map,
      target
    })
    const packed = readManifest((await readZip(target)).get('bp/manifest.json')?.toString() ?? '')
    expect(packed?.header.uuid).toBe(map[BP])
    expect(packed?.header.uuid).not.toBe(BP)
    expect(await readFile(join(tree.root, 'bp/manifest.json'), 'utf8')).toContain(BP)
  })

  it('没有包时拒绝，不留下文件', async () => {
    tree = await makeTree({ 'a.txt': '' })
    const target = join(tree.root, 'out.zip')
    const result = await buildPackage({
      dir: tree.root,
      type: 'addon',
      packs: [],
      uuids: {},
      target
    })
    expect(result).toMatchObject({ kind: 'invalid', code: 'no_packs' })
  })
})

describe('planUuidMap', () => {
  it('已有的沿用，新出现的随机生成且互不相同', () => {
    const manifest = readManifest(manifestText('data', BP))
    const first = planUuidMap(manifest ? [manifest] : [], {})
    expect(first.added).toBe(true)
    expect(Object.keys(first.map)).toHaveLength(2)
    expect(new Set(Object.values(first.map)).size).toBe(2)
    const again = planUuidMap(manifest ? [manifest] : [], first.map)
    expect(again).toEqual({ map: first.map, added: false })
  })
})

describe('sourceUuidsOf', () => {
  it('各包的 header 与模块 UUID 去重排序；顺序不同的同一组 UUID 相同', () => {
    const bp = readManifest(manifestText('data', BP))
    const rp = readManifest(manifestText('resources', RP))
    const both = sourceUuidsOf([bp, rp].filter((m) => m !== null))
    expect(both).toEqual([BP, `${BP.slice(0, -1)}f`, RP, `${RP.slice(0, -1)}f`].sort())
    expect(sameUuids(both, sourceUuidsOf([rp, bp, bp].filter((m) => m !== null)))).toBe(true)
    expect(sameUuids(both, both.slice(1))).toBe(false)
  })
})
