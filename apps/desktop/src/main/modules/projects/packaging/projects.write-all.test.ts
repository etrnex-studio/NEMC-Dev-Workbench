import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { writeAll } from './projects.write-all'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nw-write-all-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('writeAll', () => {
  it('writes every file, or none when one cannot be staged', async () => {
    await writeFile(join(root, 'a.json'), 'old')
    expect(
      await writeAll([
        { file: join(root, 'a.json'), text: 'new' },
        { file: join(root, 'missing', 'b.json'), text: 'x' }
      ])
    ).toMatchObject({ code: 'write_all_failed', params: { stage: 'stage' } })
    expect(await readFile(join(root, 'a.json'), 'utf8')).toBe('old')
    expect(await readdir(root)).toEqual(['a.json'])
    const ok = await writeAll([
      { file: join(root, 'a.json'), text: 'new' },
      { file: join(root, 'c.json'), text: 'c' }
    ])
    expect(ok).toMatchObject({ kind: 'ok' })
    expect(await readFile(join(root, 'a.json'), 'utf8')).toBe('new')
  })

  it('restores the files already replaced when a later rename fails', async () => {
    await writeFile(join(root, 'a.json'), 'old')
    await mkdir(join(root, 'taken'))
    expect(
      await writeAll([
        { file: join(root, 'a.json'), text: 'new' },
        { file: join(root, 'taken'), text: 'x' }
      ])
    ).toMatchObject({ code: 'write_all_failed', params: { stage: 'commit' } })
    expect(await readFile(join(root, 'a.json'), 'utf8')).toBe('old')
    expect((await readdir(root)).sort()).toEqual(['a.json', 'taken'])
  })
})
