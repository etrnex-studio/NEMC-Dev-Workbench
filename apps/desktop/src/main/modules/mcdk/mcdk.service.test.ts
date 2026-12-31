import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fail } from '@workbench/shared'
import type { ProcessResult, ProcessRunner } from '../../infra/process-runner'
import { fromCommonDirs, scanCommon } from './mcdk.locate'
import { createMcdkService, type McdkDeps } from './mcdk.service'

const okProc = (stdout: string): ProcessResult => ({
  code: 0,
  stdout,
  stderr: '',
  error: null
})

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nw-mcdk-svc-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

async function createFakeMcdk(dir: string): Promise<string> {
  await mkdir(dir, { recursive: true })
  const exe = join(dir, 'mcdk.exe')
  await writeFile(exe, '')
  await writeFile(join(dir, 'mcdev-lane-shim.dll'), '')
  return exe
}

function makeDeps(o: {
  run: ProcessRunner
  env?: Record<string, string | undefined>
  toolsRoot?: string
  custom?: string | null
}): McdkDeps {
  let custom: string | null = o.custom ?? null
  return {
    run: o.run,
    find: async () => [],
    host: { platform: 'win32', env: o.env ?? {} },
    customPath: { get: async () => custom, set: async (p) => void (custom = p) },
    choose: async () => fail('invalid', 'cancelled', { code: 'cancelled' }),
    toolsRoot: async () => o.toolsRoot ?? join(root, 'downloads'),
    fetchJson: async () => fail('invalid', 'offline'),
    download: async () => fail('invalid', 'offline'),
    extract: async () => fail('invalid', 'unused'),
    progress: vi.fn(),
    openPath: vi.fn(async () => undefined)
  }
}

describe('mcdk.locate', () => {
  it('fromCommonDirs 直接命中 %LOCALAPPDATA%\\Programs\\MCDevTools\\mcdk.exe', async () => {
    const localAppData = join(root, 'LocalAppData')
    const exe = await createFakeMcdk(join(localAppData, 'Programs', 'MCDevTools'))
    const found = await fromCommonDirs({ platform: 'win32', env: { LOCALAPPDATA: localAppData } })
    expect(found).toEqual({ path: exe, source: 'scanned' })
  })

  it('scanCommon 并行探测盘符并在单盘超时时跳过挂起盘符', async () => {
    const started: string[] = []
    const slow = new Promise<boolean>(() => {})
    const start = Date.now()
    const found = await scanCommon(
      { platform: 'win32', env: {} },
      {
        driveTimeoutMs: 30,
        probeDrive: (drive) => {
          started.push(drive)
          return drive === 'C:\\' ? slow : Promise.resolve(false)
        }
      }
    )
    expect(found).toEqual([])
    expect(started.length).toBe(8)
    expect(Date.now() - start).toBeLessThan(400)
  })
})

describe('createMcdkService', () => {
  it('并发 status() 去重为单次探测，并复用缓存直到文件失效', async () => {
    const localAppData = join(root, 'LocalAppData')
    const exe = await createFakeMcdk(join(localAppData, 'Programs', 'MCDevTools'))
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const run = vi.fn<ProcessRunner>(async () => {
      await gate
      return okProc('1.6.5\n')
    })
    const service = createMcdkService(makeDeps({ run, env: { LOCALAPPDATA: localAppData } }))

    const p1 = service.status()
    const p2 = service.status()
    const p3 = service.status()
    release()
    const [r1, r2, r3] = await Promise.all([p1, p2, p3])
    expect(r1).toMatchObject({ state: 'found', path: exe, source: 'scanned', version: '1.6.5' })
    expect(r2).toEqual(r1)
    expect(r3).toEqual(r1)
    expect(run).toHaveBeenCalledTimes(1)

    // 命中缓存不再触发 mcdk.exe
    expect(await service.status()).toEqual(r1)
    expect(run).toHaveBeenCalledTimes(1)

    // 缓存路径失效后重新探测
    await rm(exe, { force: true })
    const afterDelete = await service.status()
    expect(afterDelete.path).not.toBe(exe)
  })
})
