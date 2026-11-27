import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { makeTree, type TempTree } from '../__fixtures__/temp-tree'
import { checkProject } from './check'
import { createNodeFileSystem } from './node-file-system'

const ID = '01JD7Q2V9K6Q3W8Y5N4M2R1T0S'
const fs = createNodeFileSystem()
let tree: TempTree | null = null

function marker(id: string): string {
  return JSON.stringify({
    version: 1,
    id,
    name: '项目',
    type: 'addon',
    packs: [],
    createdWith: { method: 'register' }
  })
}

afterEach(async () => {
  await tree?.cleanup()
  tree = null
})

describe('checkProject', () => {
  it('目录与标记都在且 ID 一致时为 ok', async () => {
    tree = await makeTree({ '.mcwb/workbench.json': marker(ID) })
    expect(await checkProject({ dir: tree.root, expectedId: ID }, fs)).toBe('ok')
  })

  it('目录不存在或是文件时为 missing_dir', async () => {
    tree = await makeTree({ 'file.txt': 'x' })
    const dirs = [join(tree.root, 'gone'), join(tree.root, 'file.txt')]
    for (const dir of dirs)
      expect(await checkProject({ dir, expectedId: ID }, fs)).toBe('missing_dir')
  })

  it('标记不存在或无法解析时为 missing_marker', async () => {
    tree = await makeTree({ 'a/x.txt': '', 'b/.mcwb/workbench.json': '{"version": 1, "id": 3}' })
    for (const sub of ['a', 'b']) {
      const dir = join(tree.root, sub)
      expect(await checkProject({ dir, expectedId: ID }, fs)).toBe('missing_marker')
    }
  })

  it('标记中的 ID 与索引不同时为 mismatch', async () => {
    tree = await makeTree({ '.mcwb/workbench.json': marker('01JE0000000000000000000000') })
    expect(await checkProject({ dir: tree.root, expectedId: ID }, fs)).toBe('mismatch')
  })
})
