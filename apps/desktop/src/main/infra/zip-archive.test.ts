import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { makeZip } from './__fixtures__/zip'
import { extractZip, safeEntryPath, type ZipBudget } from './zip-archive'

let root = ''
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nw-zip-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('zip 解压', () => {
  it('存储与 deflate 条目、GBK 文件名、跳过 __MACOSX', async () => {
    const zip = join(root, 'a.mcaddon')
    await writeFile(
      zip,
      makeZip([
        { name: 'BP/manifest.json', data: '{"a":1}' },
        { name: 'RP/texts/zh_CN.lang', data: 'x'.repeat(500), deflate: true },
        {
          name: Buffer.from([0xd6, 0xd0, 0xce, 0xc4, 0x2e, 0x74, 0x78, 0x74]),
          data: 'gbk',
          utf8: false
        },
        { name: '__MACOSX/BP/._manifest.json', data: 'junk' }
      ])
    )
    const out = join(root, 'out')
    expect(await extractZip(zip, out)).toEqual({ kind: 'ok', value: 3 })
    expect(await readFile(join(out, 'BP', 'manifest.json'), 'utf8')).toBe('{"a":1}')
    expect((await readFile(join(out, 'RP', 'texts', 'zh_CN.lang'), 'utf8')).length).toBe(500)
    expect(await readFile(join(out, '中文.txt'), 'utf8')).toBe('gbk')
  })

  it('拒绝越出目录的路径与超出上限的内容', async () => {
    const evil = join(root, 'evil.zip')
    await writeFile(evil, makeZip([{ name: '../escape.txt', data: 'x' }]))
    expect(await extractZip(evil, join(root, 'o1'))).toMatchObject({ code: 'zip_unsafe_path' })
    const big = join(root, 'big.zip')
    await writeFile(big, makeZip([{ name: 'a.txt', data: 'y'.repeat(4096), deflate: true }]))
    const small = (): ZipBudget => ({
      limits: { maxEntries: 10, maxBytes: 5000 },
      entries: 0,
      total: 0
    })
    expect(
      await extractZip(big, join(root, 'o2'), {
        ...small(),
        limits: { maxEntries: 10, maxBytes: 1024 }
      })
    ).toMatchObject({ code: 'zip_too_large' })
    // 同一份额度用于两次解压：第一次 4096 字节，第二次超出合计的 5000
    const shared = small()
    expect((await extractZip(big, join(root, 'o4'), shared)).kind).toBe('ok')
    expect(await extractZip(big, join(root, 'o5'), shared)).toMatchObject({ code: 'zip_too_large' })
    await writeFile(join(root, 'not.zip'), 'hello')
    expect(await extractZip(join(root, 'not.zip'), join(root, 'o3'))).toMatchObject({
      code: 'bad_archive'
    })
    expect(safeEntryPath('C:/x')).toBeNull()
    expect(safeEntryPath('a\\b/./c')).toBe('a/b/c')
  })
})
