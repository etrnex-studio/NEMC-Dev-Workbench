import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isDirectory, isFile, pathExists } from './fs-probe'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'nw-probe-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('fs probe', () => {
  it('tells files, directories and missing paths apart', async () => {
    const file = join(dir, 'a.txt')
    await writeFile(file, 'a')
    expect([await pathExists(file), await isFile(file), await isDirectory(file)]).toEqual([
      true,
      true,
      false
    ])
    expect([await pathExists(dir), await isFile(dir), await isDirectory(dir)]).toEqual([
      true,
      false,
      true
    ])
    const missing = join(dir, 'missing')
    expect([await pathExists(missing), await isFile(missing), await isDirectory(missing)]).toEqual([
      false,
      false,
      false
    ])
  })
})
