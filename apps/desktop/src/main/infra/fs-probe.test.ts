import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isDirectory, isFile, pathExists, resolveCmdNodeTarget } from './fs-probe'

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

  it('resolves existing JS targets from npm .cmd shims and ignores missing targets', async () => {
    const entry = join(dir, 'cli.mjs')
    const cmd = join(dir, 'tool.cmd')
    await writeFile(entry, 'console.log(1)')
    await writeFile(cmd, '@echo off\r\n"%_prog%" "%dp0%\\cli.mjs" %*\r\n')
    expect(await resolveCmdNodeTarget(cmd)).toBe(entry)

    const broken = join(dir, 'broken.cmd')
    await writeFile(broken, '@echo off\r\n"%_prog%" "%dp0%\\missing.js" %*\r\n')
    expect(await resolveCmdNodeTarget(broken)).toBeNull()
  })

  it('ignores REM and :: comment lines when resolving .cmd targets', async () => {
    const decoy = join(dir, 'decoy.js')
    const real = join(dir, 'real.mjs')
    const cmd = join(dir, 'commented.cmd')
    await writeFile(decoy, 'console.log(0)')
    await writeFile(real, 'console.log(1)')
    await writeFile(
      cmd,
      [
        '@echo off',
        'REM "%_prog%" "%dp0%\\decoy.js" %*',
        ':: "%_prog%" "%dp0%\\decoy.js" %*',
        '"%_prog%" "%dp0%\\real.mjs" %*'
      ].join('\r\n')
    )
    expect(await resolveCmdNodeTarget(cmd)).toBe(real)

    const onlyComments = join(dir, 'only-comments.cmd')
    await writeFile(onlyComments, 'REM "%dp0%\\real.mjs"\r\n:: "%dp0%\\real.mjs"\r\n')
    expect(await resolveCmdNodeTarget(onlyComments)).toBeNull()
  })

  it('rejects parent directory traversal and oversized .cmd files', async () => {
    const sub = join(dir, 'sub')
    const outside = join(dir, 'outside.js')
    await writeFile(outside, 'console.log(1)')
    const { mkdir } = await import('node:fs/promises')
    await mkdir(sub, { recursive: true })
    const escaping = join(sub, 'escape.cmd')
    await writeFile(escaping, '@echo off\r\n"%_prog%" "%dp0%\\..\\outside.js" %*\r\n')
    expect(await resolveCmdNodeTarget(escaping)).toBeNull()

    const real = join(dir, 'ok.js')
    await writeFile(real, 'console.log(1)')
    const huge = join(dir, 'huge.cmd')
    await writeFile(huge, `${' '.repeat(65 * 1024)}\r\n"%_prog%" "%dp0%\\ok.js" %*\r\n`)
    expect(await resolveCmdNodeTarget(huge)).toBeNull()
  })
})
