import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { makeTree, manifestText, type TempTree } from '../__fixtures__/temp-tree'
import { mergePackList, planPackLists, syncPackLists } from './pack-lists'

const BP = '11111111-1111-4111-8111-111111111111'
const NEW = '55555555-5555-4555-8555-555555555555'
const OTHER = '99999999-9999-4999-8999-999999999999'
let tree: TempTree | null = null

afterEach(async () => {
  await tree?.cleanup()
  tree = null
})

describe('mergePackList', () => {
  it('项目的包换成最新版本，外部条目原样保留，顺序不变，新包追加', () => {
    const current = [
      { pack_id: OTHER, version: [9, 9, 9] },
      { pack_id: BP.toUpperCase(), type: 'Addon', version: [0, 0, 1] }
    ]
    const own = [
      { kind: 'behavior', uuid: BP, version: [1, 2, 0] },
      { kind: 'behavior', uuid: 'new', version: [1, 0, 0] }
    ] as const
    expect(mergePackList(current, own)).toEqual([
      { pack_id: OTHER, version: [9, 9, 9] },
      { pack_id: BP, type: 'Addon', version: [1, 2, 0] },
      { pack_id: 'new', type: 'Addon', version: [1, 0, 0] }
    ])
  })

  it('刚移除的包从列表中删掉', () => {
    expect(mergePackList([{ pack_id: OTHER }], [], { dropped: new Set([OTHER]) })).toEqual([])
  })

  it('换了 uuid 的包留在原位', () => {
    const current = [{ pack_id: BP }, { pack_id: OTHER }]
    const own = [{ kind: 'behavior', uuid: NEW, version: [1, 0, 0] }] as const
    expect(mergePackList(current, own, { renamed: new Map([[BP, NEW]]) })).toEqual([
      { pack_id: NEW, type: 'Addon', version: [1, 0, 0] },
      { pack_id: OTHER }
    ])
  })
})

describe('planPackLists', () => {
  it('按还没写入的 manifest 算出列表，不写文件', async () => {
    tree = await makeTree({
      'bp/manifest.json': manifestText('data', BP),
      'world_behavior_packs.json': JSON.stringify([{ pack_id: BP }, { pack_id: OTHER }])
    })
    const planned = await planPackLists({
      dir: tree.root,
      listDir: '.',
      packs: [{ path: 'bp', kind: 'behavior' }],
      renamed: new Map([[BP, NEW]]),
      pending: new Map([['bp', manifestText('data', NEW)]])
    })
    expect(planned.kind).toBe('ok')
    if (planned.kind !== 'ok') return
    const behavior = planned.value.find((w) => w.name === 'world_behavior_packs.json')
    expect(JSON.parse(behavior?.text ?? '')).toEqual([
      { pack_id: NEW, type: 'Addon', version: [1, 0, 0] },
      { pack_id: OTHER }
    ])
    const onDisk = await readFile(join(tree.root, 'world_behavior_packs.json'), 'utf8')
    expect(JSON.parse(onDisk)).toEqual([{ pack_id: BP }, { pack_id: OTHER }])
  })
})

describe('syncPackLists', () => {
  it('按 manifest 写两个列表文件；无法解析的列表不覆盖', async () => {
    tree = await makeTree({ 'bp/manifest.json': manifestText('data', BP) })
    const input = {
      dir: tree.root,
      listDir: '.',
      packs: [{ path: 'bp', kind: 'behavior' }]
    } as const
    expect(await syncPackLists(input)).toMatchObject({ kind: 'ok', value: { changed: true } })
    const text = await readFile(join(tree.root, 'world_behavior_packs.json'), 'utf8')
    expect(JSON.parse(text)).toEqual([{ pack_id: BP, type: 'Addon', version: [1, 0, 0] }])
    expect(await readFile(join(tree.root, 'world_resource_packs.json'), 'utf8')).toBe('[]\n')
    expect(await syncPackLists(input)).toMatchObject({ value: { changed: false } })
    await writeFile(join(tree.root, 'world_resource_packs.json'), '{坏的')
    expect(await syncPackLists(input)).toMatchObject({ code: 'pack_list_unreadable' })
  })
})
