import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fail, isOk, ok } from '@workbench/shared'
import { createTracyService, TRACY_VERSION, type TracyDeps } from './tracy.service'

let root: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nw-tracy-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

function deps(over: Partial<TracyDeps> = {}) {
  let custom: string | null = null
  const launch = vi.fn<TracyDeps['launch']>(async () => ({
    pid: 42,
    exited: new Promise<number | null>(() => undefined)
  }))
  const value: TracyDeps = {
    root: async () => join(root, 'toolkits', 'tracy'),
    customPath: { get: async () => custom, set: async (p) => void (custom = p) },
    choose: async () => ok(join(root, 'tracy-profiler.exe')),
    download: async (request) => {
      await writeFile(request.dest, 'zip')
      return ok({ size: 3 })
    },
    extract: async (_zip, dest) => {
      await mkdir(dest, { recursive: true })
      await writeFile(join(dest, 'tracy-profiler.exe'), 'exe')
      return ok(1)
    },
    progress: () => undefined,
    openPath: async () => undefined,
    launch,
    tcpTable: async () => ok([]),
    ...over
  }
  return { value, launch }
}

describe('tracy service', () => {
  it('downloads the pinned version into toolkits/tracy/<version> and cleans up', async () => {
    const service = createTracyService(deps().value)
    expect((await service.status()).state).toBe('missing')
    const done = await service.download()
    expect(isOk(done) && done.value).toMatchObject({
      state: 'found',
      source: 'downloaded',
      path: join(root, 'toolkits', 'tracy', TRACY_VERSION, 'tracy-profiler.exe')
    })
    expect(await readdir(join(root, 'toolkits', 'tracy'))).toEqual([TRACY_VERSION])
  })

  it('keeps the previous install when extraction fails', async () => {
    const extract = async () => fail('invalid', 'bad zip', { code: 'zip' })
    const service = createTracyService(deps({ extract }).value)
    expect(isOk(await service.download())).toBe(false)
    expect(await readdir(join(root, 'toolkits', 'tracy'))).toEqual([])
  })

  it('rejects a chosen file that is not tracy-profiler.exe', async () => {
    const chosen = join(root, 'other.exe')
    await writeFile(chosen, 'exe')
    const service = createTracyService(deps({ choose: async () => ok(chosen) }).value)
    const status = await service.choosePath()
    expect(isOk(status) && status.value.state).toBe('invalid')
    expect((await service.resetPath()).customPath).toBeNull()
  })

  it('opens a capture file, and refuses when nothing is installed', async () => {
    const { value, launch } = deps()
    const service = createTracyService(value)
    expect(isOk(await service.open('a.tracy'))).toBe(false)
    await service.download()
    expect(isOk(await service.open('a.tracy'))).toBe(true)
    expect(launch.mock.calls[0]?.[1]).toEqual(['a.tracy'])
  })
})

describe('tracy live connection', () => {
  const rows = (...list: [number, string, number][]) =>
    list.map(([localPort, state, pid]) => ({ localPort, remote: '0.0.0.0:0', state, pid }))

  it('connects to the only listener owned by the game', async () => {
    const tcpTable = async () => ok(rows([8086, 'LISTENING', 9], [8087, 'LISTENING', 42]))
    const { value, launch } = deps({ tcpTable })
    const service = createTracyService(value)
    await service.download()
    const done = await service.connect(42)
    expect(isOk(done) && done.value).toEqual({ port: 8087 })
    expect(launch.mock.calls[0]?.[1]).toEqual(['-a', '127.0.0.1', '-p', '8087'])
  })

  it('refuses a busy endpoint and asks for Tracy before looking for ports', async () => {
    const tcpTable = vi.fn(async () => ok(rows([8086, 'LISTENING', 42], [8086, 'ESTABLISHED', 42])))
    const service = createTracyService(deps({ tcpTable }).value)
    const missing = await service.connect(42)
    expect(!isOk(missing) && missing.code).toBe('tracy_missing')
    expect(tcpTable).not.toHaveBeenCalled()
    await service.download()
    const busy = await service.connect(42)
    expect(!isOk(busy) && busy.code).toBe('tracy_busy')
  })

  it('leaves the choice to Tracy when the game listens on several ports', async () => {
    const tcpTable = async () => ok(rows([8086, 'LISTENING', 42], [8090, 'LISTENING', 42]))
    const { value, launch } = deps({ tcpTable })
    const service = createTracyService(value)
    await service.download()
    const done = await service.connect(42)
    expect(isOk(done) && done.value).toEqual({ port: null })
    expect(launch.mock.calls[0]?.[1]).toEqual([])
    const none = await createTracyService(deps({ tcpTable: async () => ok([]) }).value).connect(1)
    expect(!isOk(none) && none.code).toBe('tracy_no_endpoint')
  })
})
