import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { makeTree, type TempTree } from '../__fixtures__/temp-tree'
import { MC_STUDIO_SKIP } from '../mcstudio/scan'
import { createNodeFileSystem } from '../project/node-file-system'
import { copyPlanned } from './copy-planned'
import type { FileSystemPort } from '../ports'
import { PLAN_FILE_LIMIT, planFiles } from './plan-files'

const fs = createNodeFileSystem()
let trees: TempTree[] = []

async function tree(files: Record<string, string> = {}): Promise<TempTree> {
  const made = await makeTree(files)
  trees.push(made)
  return made
}

afterEach(async () => {
  await Promise.all(trees.map((t) => t.cleanup()))
  trees = []
})

describe('planFiles', () => {
  it('列出文件与目录，任意层级跳过 skip 中的名称与 .git', async () => {
    const source = await tree({
      'work.mcscfg': '{}',
      'studio.json': '{}',
      '.mcs/state': '',
      '.git/HEAD': '',
      'behavior_pack/manifest.json': '{}',
      'behavior_pack/.unsavemark': '',
      'behavior_pack/entities/a.json': '{}',
      'resource_pack/edit.log': '',
      'empty/': ''
    })
    const plan = await planFiles({ root: source.root, skip: MC_STUDIO_SKIP }, fs)
    expect(plan).toEqual({
      files: ['behavior_pack/entities/a.json', 'behavior_pack/manifest.json'],
      dirs: ['behavior_pack', 'behavior_pack/entities', 'empty', 'resource_pack'],
      totalFiles: 2,
      truncated: false
    })
  })

  it('根目录不存在时为空计划', async () => {
    const source = await tree()
    const plan = await planFiles({ root: join(source.root, 'gone'), skip: [] }, fs)
    expect(plan).toEqual({ files: [], dirs: [], totalFiles: 0, truncated: false })
  })
})

describe('copyPlanned', () => {
  it('按计划复制并报告进度', async () => {
    const source = await tree({ 'a/b.txt': 'B', 'c.txt': 'C', 'skip.me': 'x', 'keep/': '' })
    const target = await tree()
    const to = join(target.root, 'out')
    const plan = await planFiles({ root: source.root, skip: ['skip.me'] }, fs)
    const progress: [number, number][] = []
    await copyPlanned({
      from: source.root,
      to,
      ...plan,
      onProgress: (d, t) => progress.push([d, t])
    })
    expect(await readFile(join(to, 'a', 'b.txt'), 'utf8')).toBe('B')
    expect(await readFile(join(to, 'c.txt'), 'utf8')).toBe('C')
    expect(await fs.exists(join(to, 'skip.me'))).toBe(false)
    expect(await fs.list(join(to, 'keep'))).toEqual([])
    expect(progress).toEqual([
      [1, 2],
      [2, 2]
    ])
  })

  it.each([['../escape.txt'], ['a/../../escape.txt'], ['/abs.txt'], ['C:\\abs.txt'], ['..\\x']])(
    '拒绝不安全的路径 %s，且不复制任何文件',
    async (bad) => {
      const source = await tree({ 'ok.txt': 'x' })
      const target = await tree()
      const to = join(target.root, 'out')
      await expect(
        copyPlanned({ from: source.root, to, files: ['ok.txt', bad], dirs: [] })
      ).rejects.toThrow('拒绝复制不安全的路径')
      expect(await fs.exists(to)).toBe(false)
    }
  )

  it('目录列表中的 .. 同样拒绝', async () => {
    const target = await tree()
    await expect(
      copyPlanned({ from: target.root, to: join(target.root, 'out'), files: [], dirs: ['..'] })
    ).rejects.toThrow('拒绝复制不安全的路径')
  })

  it('目标已有同名文件时不覆盖', async () => {
    const source = await tree({ 'a.txt': 'new' })
    const target = await tree({ 'a.txt': 'old' })
    await expect(
      copyPlanned({ from: source.root, to: target.root, files: ['a.txt'], dirs: [] })
    ).rejects.toThrow()
    expect(await readFile(join(target.root, 'a.txt'), 'utf8')).toBe('old')
  })
})

describe('planFiles：保留已有仓库', () => {
  it('includeGit 时复制根目录的 .git，子目录中的 .git 仍跳过', async () => {
    const root = await makeTree({
      'a.txt': 'a',
      '.git/HEAD': 'ref: refs/heads/main',
      '.git/objects/ab/cd': 'x',
      'sub/.git/HEAD': 'nested'
    })
    const fs = createNodeFileSystem()
    const plain = await planFiles({ root: root.root, skip: [] }, fs)
    expect(plain.files).toEqual(['a.txt'])
    const withGit = await planFiles({ root: root.root, skip: [], includeGit: true }, fs)
    expect(withGit.files).toEqual(
      expect.arrayContaining(['a.txt', '.git/HEAD', '.git/objects/ab/cd'])
    )
    expect(withGit.files).not.toContain('sub/.git/HEAD')
    expect(withGit.dirs).toContain('.git')
    await root.cleanup()
  })
})

describe('planFiles：文件数上限', () => {
  /** 只实现 list 的内存目录：root 下 rootFiles 个文件，.git 下 gitFiles 个文件。 */
  const fakeFs = (rootFiles: number, gitFiles: number): FileSystemPort => {
    const files = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ name: `f${i}`, kind: 'file' as const }))
    return {
      list: async (dir: string) =>
        dir.endsWith('.git')
          ? files(gitFiles)
          : [...files(rootFiles), { name: '.git', kind: 'dir' as const }]
    } as unknown as FileSystemPort
  }

  it('工作区与 .git 合计超过上限时标记 truncated', async () => {
    const half = PLAN_FILE_LIMIT / 2 + 1
    const plan = await planFiles({ root: 'r', skip: [], includeGit: true }, fakeFs(half, half))
    expect(plan.truncated).toBe(true)
    expect(plan.totalFiles).toBe(half * 2)
  })

  it('合计不超过上限时完整列出', async () => {
    const plan = await planFiles({ root: 'r', skip: [], includeGit: true }, fakeFs(10, 10))
    expect(plan).toMatchObject({ truncated: false, totalFiles: 20 })
    expect(plan.files).toHaveLength(20)
  })
})
