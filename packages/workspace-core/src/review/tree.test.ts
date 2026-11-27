import { afterEach, describe, expect, it } from 'vitest'
import { makeTree, type TempTree } from '../__fixtures__/temp-tree'
import { readPackageTree } from './tree'

let tree: TempTree | null = null

afterEach(async () => {
  await tree?.cleanup()
  tree = null
})

describe('readPackageTree', () => {
  it('列出全部条目（含空目录）并按路径排序；只读取列出的文件的开头', async () => {
    tree = await makeTree({ 'bp/entities/': '', 'bp/manifest.json': '{"a":1}', 'z.txt': 'zz' })
    const pkg = await readPackageTree(tree.root)
    expect(pkg.entries).toEqual([
      { path: 'bp', dir: true, size: 0 },
      { path: 'bp/entities', dir: true, size: 0 },
      { path: 'bp/manifest.json', dir: false, size: 7 },
      { path: 'z.txt', dir: false, size: 2 }
    ])
    expect(new TextDecoder().decode((await pkg.read('bp/manifest.json', 4)) ?? undefined)).toBe(
      '{"a"'
    )
    expect(await pkg.read('bp/entities', 4)).toBeNull()
    expect(await pkg.read('../outside', 4)).toBeNull()
  })
})
