import { existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isOk, ok } from '@workbench/shared'
import type { ProcessResult, ProcessRunner, StreamingRunner } from '../../infra/process-runner'
import { createPythonEnvService, type PythonEnvDeps } from './python-env.service'

/**
 * 假的文件表：解释器检测是 Windows 的约定（默认安装位置、py 启动器的输出都是 Windows 路径），
 * 测试用 Windows 路径与这张表，不依赖主机的文件系统，在任何系统上结果相同。
 */
let files: Set<string>

beforeEach(() => {
  files = new Set()
})

/** 一个假的解释器：版本、pylint --version 的输出与 sdk 的版本；null 为没有安装，noPip 为没有 pip。 */
interface FakePython {
  readonly version: string
  readonly pylint?: string | null
  readonly sdk?: string | null | 'noPip'
}

const PYLINT_193 = 'pylint 1.9.3, \nastroid 1.6.5\nPython 2.7.18\n'
const SDK = 'mc-netease-sdk'
const done = (stdout: string): ProcessResult => ({ code: 0, stdout, stderr: '', error: null })
const exited = (stderr: string): ProcessResult => ({ code: 1, stdout: '', stderr, error: null })

/** 在系统盘根目录的 name 文件夹里放一个解释器（只登记进文件表）。 */
function exe(name: string): string {
  const path = `C:\\${name}\\python.exe`
  files.add(path)
  return path
}

function pipShow(py: FakePython, file: string): ProcessResult {
  if (py.sdk === 'noPip') return exited(`${file}: No module named pip\r\n`)
  if (!py.sdk) return exited(`WARNING: Package(s) not found: ${SDK}\r\n`)
  return done(`Name: ${SDK}\r\nVersion: ${py.sdk}\r\nSummary: stubs\r\n`)
}

function answer(py: FakePython, file: string, args: readonly string[]): ProcessResult {
  if (args.includes('-c')) return done(`${py.version}\r\n`)
  if (args.includes('pip')) return pipShow(py, file)
  return py.pylint ? done(py.pylint) : exited(`${file}: No module named pylint\r\n`)
}

function setup(o: {
  pythons?: Record<string, FakePython>
  onPath?: string[]
  launcher?: string
  custom?: string
}) {
  let custom: string | null = o.custom ?? null
  const pythons = o.pythons ?? {}
  const run = vi.fn<ProcessRunner>(async (file, args) => {
    if (args[0] === '-0p') return done(o.launcher ?? '')
    const py = pythons[file]
    if (!py || !files.has(file)) return { code: null, stdout: '', stderr: '', error: 'not_found' }
    return answer(py, file, args)
  })
  const find = vi.fn<PythonEnvDeps['find']>(async (name) => {
    if (name === 'py') return o.launcher === undefined ? [] : ['C:\\Windows\\py.exe']
    return name === 'python' ? (o.onPath ?? []) : []
  })
  const choose = vi.fn<PythonEnvDeps['choose']>(async () => ok('C:\\none.exe'))
  const stream = vi.fn<StreamingRunner>(async () => done(''))
  const deps: PythonEnvDeps = {
    run,
    stream,
    output: vi.fn(),
    find,
    host: { platform: 'win32', env: { SystemDrive: 'C:' } },
    isFile: async (path) => files.has(path),
    customPath: { get: async () => custom, set: async (p) => void (custom = p) },
    choose
  }
  return { service: createPythonEnvService(deps), run, stream, choose, saved: () => custom }
}

/** 模块列表的 [id, 状态, 版本]。 */
const modulesOf = (status: {
  modules: readonly { id: string; state: string; version: string | null }[]
}) => status.modules.map((m) => [m.id, m.state, m.version])

describe('python environment detection', () => {
  it('reports missing when no interpreter is found, with both modules unknown', async () => {
    const { service, run } = setup({})
    const status = await service.status()
    expect(status).toMatchObject({ state: 'missing', path: null, source: null, pip: null })
    expect(modulesOf(status)).toEqual([
      ['pylint', 'unknown', null],
      ['sdk', 'unknown', null]
    ])
    expect(run).not.toHaveBeenCalled()
  })

  it('prefers the default install location and reports both modules as installed', async () => {
    const py27 = exe('Python27')
    const py3 = exe('py312')
    const { service } = setup({
      pythons: {
        [py27]: { version: '2.7.18', pylint: PYLINT_193, sdk: '3.10.0.81573' },
        [py3]: { version: '3.12.1' }
      },
      onPath: [py3]
    })
    const status = await service.status()
    expect(status).toMatchObject({
      state: 'ready',
      path: py27,
      source: 'auto',
      pythonVersion: '2.7.18',
      pip: true
    })
    expect(status.modules).toEqual([
      {
        id: 'pylint',
        name: 'pylint',
        version: '1.9.3',
        astroidVersion: '1.6.5',
        state: 'installed',
        error: null,
        target: '1.9.3',
        targetAstroid: '1.6.5'
      },
      {
        id: 'sdk',
        name: SDK,
        version: '3.10.0.81573',
        astroidVersion: null,
        state: 'installed',
        error: null,
        target: null,
        targetAstroid: null
      }
    ])
  })

  it('marks non-calibrated pylint or astroid versions as outdated without blocking the environment', async () => {
    const py27 = exe('Python27')
    const cases: readonly [string, string, string][] = [
      ['pylint 1.9.5, \nastroid 1.6.6\n', '1.9.5', '1.6.6'],
      ['pylint 1.8.2, \nastroid 1.6.5\n', '1.8.2', '1.6.5'],
      ['pylint 1.9.3, \nastroid 1.6.6\n', '1.9.3', '1.6.6']
    ]
    for (const [pylint, expectedPylint, expectedAstroid] of cases) {
      const { service } = setup({
        pythons: { [py27]: { version: '2.7.18', pylint, sdk: '1.0' } }
      })
      const status = await service.status()
      expect(status.state).toBe('ready')
      expect(status.modules[0]).toMatchObject({
        id: 'pylint',
        state: 'outdated',
        version: expectedPylint,
        astroidVersion: expectedAstroid,
        target: '1.9.3',
        targetAstroid: '1.6.5'
      })
      expect(status.modules[1]).toMatchObject({ id: 'sdk', state: 'installed', version: '1.0' })
    }
  })

  it('reports missing modules as incomplete', async () => {
    const py27 = exe('Python27')
    const { service } = setup({ pythons: { [py27]: { version: '2.7.18' } } })
    const status = await service.status()
    expect(status).toMatchObject({ state: 'incomplete', pip: true })
    expect(status.modules.map((m) => [m.id, m.state, m.error])).toEqual([
      ['pylint', 'missing', null],
      ['sdk', 'missing', null]
    ])
  })

  it('reports the stub as unknown and pip as missing when pip cannot run', async () => {
    const py27 = exe('Python27')
    const { service } = setup({
      pythons: { [py27]: { version: '2.7.18', pylint: PYLINT_193, sdk: 'noPip' } }
    })
    const status = await service.status()
    expect(status).toMatchObject({ state: 'incomplete', pip: false })
    expect(modulesOf(status)).toEqual([
      ['pylint', 'installed', '1.9.3'],
      ['sdk', 'unknown', null]
    ])
  })

  it('keeps the last output line when pylint or pip fails for another reason', async () => {
    const py27 = exe('Python27')
    const { service, run } = setup({ pythons: { [py27]: { version: '2.7.18' } } })
    run.mockImplementation(async (_file, args) => {
      if (args.includes('-c')) return done('2.7.18\n')
      return exited('Traceback\nImportError: No module named backports.functools_lru_cache\n')
    })
    const status = await service.status()
    expect(status).toMatchObject({ state: 'incomplete', pip: null })
    expect(status.modules.map((m) => [m.state, m.error])).toEqual([
      ['missing', 'ImportError: No module named backports.functools_lru_cache'],
      ['unknown', 'ImportError: No module named backports.functools_lru_cache']
    ])
  })

  it('reports the Python found when none of them is 2.7, and skips store aliases', async () => {
    const py3 = exe('py312')
    const alias = 'C:\\Users\\dev\\AppData\\Local\\Microsoft\\WindowsApps\\python.exe'
    const { service, run } = setup({
      pythons: { [py3]: { version: '3.12.1' } },
      onPath: [alias, py3]
    })
    const status = await service.status()
    expect(status).toMatchObject({
      state: 'invalid',
      path: py3,
      pythonVersion: '3.12.1',
      pip: null
    })
    expect(status.modules.every((m) => m.state === 'unknown')).toBe(true)
    expect(run.mock.calls.some(([file]) => file === alias)).toBe(false)
    expect(run.mock.calls.every(([, args]) => args.includes('-c'))).toBe(true)
  })

  it('finds 2.7 through the py launcher list', async () => {
    const py3 = exe('py312')
    const py27 = exe('Other27')
    const { service } = setup({
      pythons: { [py3]: { version: '3.12.1' }, [py27]: { version: '2.7.10', sdk: '1.0' } },
      onPath: [py3],
      launcher: ` -V:3.12 *  ${py3}\r\n -V:2.7     ${py27}\r\n`
    })
    expect(await service.status()).toMatchObject({
      state: 'incomplete',
      path: py27,
      pythonVersion: '2.7.10'
    })
  })

  it('runs every probe isolated in one fresh empty temp folder with an empty rcfile', async () => {
    const py27 = exe('Python27')
    const { service, run } = setup({
      pythons: { [py27]: { version: '2.7.18', pylint: PYLINT_193, sdk: '1.0' } }
    })
    const rcfiles: string[] = []
    run.mockImplementationOnce(async (_file, args, options) => {
      rcfiles.push(readFileSync(join(options?.cwd ?? '', 'pylintrc'), 'utf8'))
      expect(args.slice(0, 2)).toEqual(['-E', '-c'])
      return done('2.7.18\n')
    })
    await service.status()
    const calls = run.mock.calls
    const cwd = calls[0]?.[2]?.cwd ?? ''
    expect(dirname(cwd)).toBe(tmpdir())
    expect(basename(cwd)).toMatch(/^nw-python-/)
    expect(rcfiles).toEqual([''])
    const env = { PYLINTRC: join(cwd, 'pylintrc'), PYLINTHOME: cwd }
    expect(calls.slice(1).map(([, args, o]) => [args, o?.env])).toEqual([
      [['-E', '-m', 'pylint', `--rcfile=${join(cwd, 'pylintrc')}`, '--version'], env],
      [['-E', '-m', 'pip', 'show', SDK], env]
    ])
    expect(calls.every(([, , o]) => o?.cwd === cwd)).toBe(true)
    expect(existsSync(cwd)).toBe(false)
  })

  it('caches the result until detecting again', async () => {
    const py27 = exe('Python27')
    const { service, run } = setup({
      pythons: { [py27]: { version: '2.7.18', pylint: PYLINT_193 } }
    })
    await service.status()
    await service.status()
    expect(run).toHaveBeenCalledTimes(3)
    await service.detect()
    expect(run).toHaveBeenCalledTimes(6)
    files.delete(py27)
    expect((await service.status()).state).toBe('missing')
  })
})

describe('python interpreter choice', () => {
  it('saves a chosen 2.7 and returns to automatic detection on reset', async () => {
    const chosen = exe('Custom27')
    const { service, choose, saved } = setup({
      pythons: { [chosen]: { version: '2.7.18', pylint: PYLINT_193, sdk: '1.0' } }
    })
    choose.mockResolvedValueOnce(ok(chosen))
    const status = await service.choosePath()
    expect(isOk(status) && status.value).toMatchObject({
      state: 'ready',
      source: 'custom',
      customPath: chosen
    })
    expect(saved()).toBe(chosen)
    expect(await service.resetPath()).toMatchObject({ customPath: null, source: null })
  })

  it('refuses a Python that is not 2.7 or cannot run, without saving it', async () => {
    const py3 = exe('py312')
    const { service, choose, saved } = setup({ pythons: { [py3]: { version: '3.12.1' } } })
    choose.mockResolvedValueOnce(ok(py3))
    const wrong = await service.choosePath()
    expect(!isOk(wrong) && wrong).toMatchObject({
      code: 'python_not_27',
      params: { version: '3.12.1' }
    })
    const broken = await service.choosePath()
    expect(!isOk(broken) && broken.code).toBe('python_invalid')
    expect(saved()).toBeNull()
  })

  it('reports a saved path that no longer runs as invalid', async () => {
    const chosen = exe('Custom27')
    const { service, choose } = setup({ pythons: { [chosen]: { version: '2.7.18' } } })
    choose.mockResolvedValueOnce(ok(chosen))
    await service.choosePath()
    files.delete(chosen)
    expect(await service.status()).toMatchObject({
      state: 'invalid',
      source: 'custom',
      path: chosen,
      pythonVersion: null
    })
  })
})

describe('runIsolated', () => {
  it('runs the detected 2.7 with -E in a fresh folder with PYLINTRC and PYLINTHOME, and refuses without a 2.7', async () => {
    const py27 = exe('Python27')
    const { service, stream } = setup({
      pythons: { [py27]: { version: '2.7.18', pylint: PYLINT_193, sdk: '1.0' } }
    })
    let cwd = ''
    stream.mockImplementationOnce(async (file, args, options) => {
      cwd = options?.cwd ?? ''
      expect(file).toBe(py27)
      expect(args).toEqual(['-E', '-B', 'launcher.py'])
      expect(options?.env).toEqual({ PYLINTRC: join(cwd, 'pylintrc'), PYLINTHOME: cwd })
      expect(options?.timeoutMs).toBe(1000)
      return done('')
    })
    expect(await service.runIsolated(['-B', 'launcher.py'], { timeoutMs: 1000 })).toMatchObject({
      code: 0
    })
    expect(existsSync(cwd)).toBe(false)
    const none = setup({})
    expect(await none.service.runIsolated(['-B', 'x.py'], { timeoutMs: 1000 })).toMatchObject({
      error: 'not_found'
    })
    expect(none.stream).not.toHaveBeenCalled()
  })

  it('does not re-detect on every status call when the chosen file is already known to be invalid', async () => {
    const { service, run } = setup({ custom: 'C:\\gone\\python.exe' })
    expect((await service.status()).state).toBe('invalid')
    await service.status()
    await service.status()
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('early-exits on high-priority 2.7 and caps concurrency to 2 on fallback candidates', async () => {
    const py27 = exe('Python27')
    const py3a = exe('py311')
    const py3b = exe('py312')
    const fast = setup({
      pythons: {
        [py27]: { version: '2.7.18', pylint: PYLINT_193, sdk: '1.0' },
        [py3a]: { version: '3.11.4' },
        [py3b]: { version: '3.12.1' }
      },
      onPath: [py3a, py3b]
    })
    expect((await fast.service.status()).path).toBe(py27)
    expect(fast.run.mock.calls.filter(([, args]) => args.includes('-c')).map(([f]) => f)).toEqual([
      py27
    ])

    files.delete(py27)
    const fallbacks = ['a', 'b', 'c', 'd', 'e', 'f'].map((k) => exe(`other_${k}`))
    let active = 0
    let maxActive = 0
    const probed: string[] = []
    const slow = setup({
      pythons: {
        [fallbacks[0]!]: { version: '3.10.0' },
        [fallbacks[1]!]: { version: '2.7.18', pylint: PYLINT_193, sdk: '1.0' },
        [fallbacks[2]!]: { version: '3.11.0' },
        [fallbacks[3]!]: { version: '3.12.0' }
      },
      onPath: fallbacks
    })
    const orig = slow.run.getMockImplementation()!
    slow.run.mockImplementation(async (file, args, opts) => {
      if (args.includes('-c')) {
        probed.push(file)
        active += 1
        maxActive = Math.max(maxActive, active)
        await new Promise((r) => setTimeout(r, 15))
        active -= 1
      }
      return orig(file, args, opts)
    })
    expect((await slow.service.status()).path).toBe(fallbacks[1])
    expect(maxActive).toBeLessThanOrEqual(2)
    expect(probed.length).toBeLessThan(fallbacks.length)
  })
})
