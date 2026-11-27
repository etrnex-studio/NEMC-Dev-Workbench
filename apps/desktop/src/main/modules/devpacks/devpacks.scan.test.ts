import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { scanVersions, type ScanCache } from './devpacks.scan'

let root: string | null = null
afterEach(async () => {
  if (root) await rm(root, { recursive: true, force: true })
  root = null
})

async function versionDir(): Promise<string> {
  root = await mkdtemp(join(tmpdir(), 'nw-devpack-'))
  const dir = join(root, '3.6.0.1')
  await mkdir(dir)
  await writeFile(join(dir, 'Minecraft.Windows.exe'), 'exe')
  await writeFile(join(dir, 'a.dat'), 'a')
  await writeFile(join(dir, 'patch.json'), JSON.stringify({ md5: { 'a.dat': 'x', 'b.dat': 'y' } }))
  return dir
}

describe('scanVersions 的缓存', () => {
  it('清单与可执行文件没有变化时沿用上次的结果，变化后重新检查', async () => {
    const dir = await versionDir()
    const cache: ScanCache = new Map()
    const source = {
      kind: 'custom' as const,
      path: dir,
      detectedBy: 'user' as const,
      present: true
    }
    const scan = () => scanVersions([source], { platform: process.platform, cache })
    expect((await scan())[0]).toMatchObject({ status: 'incomplete', missing: 1 })
    await writeFile(join(dir, 'b.dat'), 'b')
    expect((await scan())[0]?.missing).toBe(1)
    const later = new Date(Date.now() + 5_000)
    await utimes(join(dir, 'patch.json'), later, later)
    expect((await scan())[0]).toMatchObject({ status: 'ok', missing: 0 })
  })
})
