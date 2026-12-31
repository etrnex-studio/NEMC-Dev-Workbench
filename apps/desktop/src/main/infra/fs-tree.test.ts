import { mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { moveTree, removeTree, sweepTemp, treeSize, treeSizeSum } from './fs-tree'

let root: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nw-tree-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

/** 源码目录与一个挂着联接（指向源码）的存档目录。 */
async function fixture(): Promise<{ source: string; save: string }> {
  const source = join(root, 'source')
  const save = join(root, 'save')
  await mkdir(source, { recursive: true })
  await writeFile(join(source, 'main.py'), 'print(1)')
  await mkdir(join(save, 'packs'), { recursive: true })
  await writeFile(join(save, 'level.dat'), '12345')
  await symlink(source, join(save, 'packs', 'linked'), 'junction')
  return { source, save }
}

describe('目录树', () => {
  it('统计大小时不进入联接', async () => {
    const { save, source } = await fixture()
    expect(await treeSize(save)).toBe(5)
    expect(await treeSizeSum([save, source, join(root, 'missing')])).toBe(13)
    expect(await treeSizeSum([])).toBe(0)
  })

  it('删除时只摘掉联接，源码保留', async () => {
    const { source, save } = await fixture()
    await removeTree(save)
    await expect(stat(save)).rejects.toThrow()
    expect(await readFile(join(source, 'main.py'), 'utf8')).toBe('print(1)')
  })

  it('移动后原处不再存在，目标已存在时失败', async () => {
    const { source, save } = await fixture()
    const dest = join(root, 'moved', 'save')
    await moveTree(save, dest)
    expect(await readFile(join(dest, 'level.dat'), 'utf8')).toBe('12345')
    await expect(stat(save)).rejects.toThrow()
    await expect(moveTree(source, dest)).rejects.toThrow()
  })
})

describe('sweepTemp', () => {
  it('removes only the folders with the prefix and ignores a missing directory', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'sweep-'))
    try {
      await mkdir(join(dir, 'review-a1', 'unpacked'), { recursive: true })
      await mkdir(join(dir, 'keep'))
      await writeFile(join(dir, 'review-file'), '')
      await sweepTemp(dir, 'review-')
      expect((await readdir(dir)).sort()).toEqual(['keep', 'review-file'])
      await sweepTemp(join(dir, 'missing'), 'review-')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
