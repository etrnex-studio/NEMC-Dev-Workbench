import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { describe, expect, it, vi, type Mock } from 'vitest'
import { fail, isOk } from '@workbench/shared'
import type { ProcessResult, ProcessRunner, StreamingRunner } from '../../infra/process-runner'
import { createPythonEnvService, type PythonEnvDeps } from './python-env.service'

const PYLINT_193 = 'pylint 1.9.3, \nastroid 1.6.5\n'
const PYLINT_195 = 'pylint 1.9.5, \nastroid 1.6.6\n'
const SDK = 'mc-netease-sdk'
const PYLINT_ARGS = ['-E', '-u', '-m', 'pip', 'install', 'pylint==1.9.3', 'astroid==1.6.5']
const SDK_ARGS = ['-E', '-u', '-m', 'pip', 'install', '--upgrade', SDK]

function result(code: number | null, extra: Partial<ProcessResult> = {}): ProcessResult {
  return { code, stdout: '', stderr: '', error: null, ...extra }
}

/**
 * 默认安装位置有一个解释器（Windows 路径，文件是否存在由假的 isFile 回答，不依赖主机的文件系统）；
 * 模块的探测结果由 state 决定（null 为没有安装）。
 */
async function setup(o: { version?: string } = {}) {
  const python = 'C:\\Python27\\python.exe'
  const files = new Set([python])
  const state: { pylint: string | null; sdk: string | null } = { pylint: null, sdk: null }
  const run = vi.fn<ProcessRunner>(async (_file, args) => {
    if (args.includes('-c')) return result(0, { stdout: `${o.version ?? '2.7.18'}\n` })
    if (args.includes('show')) {
      return state.sdk
        ? result(0, { stdout: `Name: ${SDK}\nVersion: ${state.sdk}\n` })
        : result(1, { stderr: `WARNING: Package(s) not found: ${SDK}\n` })
    }
    if (state.pylint) return result(0, { stdout: state.pylint })
    return result(1, { stderr: 'No module named pylint\n' })
  })
  const stream = vi.fn<StreamingRunner>(async () => result(0))
  const output = vi.fn<(line: string) => void>()
  const deps: PythonEnvDeps = {
    run,
    stream,
    output,
    find: vi.fn<PythonEnvDeps['find']>(async () => []),
    host: { platform: 'win32', env: { SystemDrive: 'C:' } },
    isFile: async (path) => files.has(path),
    customPath: { get: async () => null, set: async () => undefined },
    choose: async () => fail('invalid', '已取消', { code: 'cancelled' })
  }
  // 解释器被删除：从文件表里去掉
  const remove = (): boolean => files.delete(python)
  return { service: createPythonEnvService(deps), python, remove, stream, output, state }
}

/** 第 n 次安装调用的工作目录与选项。 */
function callOf(stream: Mock<StreamingRunner>, n: number) {
  const [file, args, options] = stream.mock.calls[n] ?? []
  return { file, args, options, cwd: options?.cwd ?? '' }
}

describe('python module install', () => {
  it('installs the calibrated pylint with the pip of the detected 2.7, isolated', async () => {
    const { service, python, stream, output, state } = await setup()
    expect((await service.status()).state).toBe('incomplete')
    let rcfile = false
    stream.mockImplementationOnce(async (_file, _args, options) => {
      rcfile = existsSync(join(options?.cwd ?? '', 'pylintrc'))
      options?.onStdout?.('Collecting pylint==1.9.3')
      options?.onOutput?.('DEPRECATION: Python 2.7 reached the end of its life')
      state.pylint = PYLINT_193
      return result(0)
    })
    const done = await service.install('pylint')
    expect(isOk(done) && done.value.modules[0]).toMatchObject({
      state: 'installed',
      version: '1.9.3',
      astroidVersion: '1.6.5',
      target: '1.9.3',
      targetAstroid: '1.6.5'
    })
    const { file, args, options, cwd } = callOf(stream, 0)
    expect(file).toBe(python)
    expect(args).toEqual(PYLINT_ARGS)
    expect(dirname(cwd)).toBe(tmpdir())
    expect(basename(cwd)).toMatch(/^nw-python-/)
    expect(rcfile).toBe(true)
    expect(options?.env).toEqual({ PYLINTRC: join(cwd, 'pylintrc'), PYLINTHOME: cwd })
    expect(options?.timeoutMs).toBe(10 * 60_000)
    expect(options?.signal).toBeInstanceOf(AbortSignal)
    expect(existsSync(cwd)).toBe(false)
    const lines = output.mock.calls.map(([line]) => line)
    expect(lines[0]).toMatch(
      /^> .*python\.exe"? -E -u -m pip install pylint==1\.9\.3 astroid==1\.6\.5$/
    )
    expect(lines.slice(1)).toEqual([
      'Collecting pylint==1.9.3',
      'DEPRECATION: Python 2.7 reached the end of its life'
    ])
  })

  it('aligns an outdated pylint 1.9.5 + astroid 1.6.6 environment to 1.9.3 + 1.6.5', async () => {
    const { service, stream, state } = await setup()
    state.pylint = PYLINT_195
    state.sdk = '3.10.0.81573'
    const before = await service.status()
    expect(before.state).toBe('ready')
    expect(before.modules[0]).toMatchObject({
      state: 'outdated',
      version: '1.9.5',
      astroidVersion: '1.6.6'
    })
    stream.mockImplementationOnce(async () => {
      state.pylint = PYLINT_193
      return result(0)
    })
    const aligned = await service.install('pylint')
    expect(isOk(aligned) && aligned.value.modules[0]).toMatchObject({
      state: 'installed',
      version: '1.9.3',
      astroidVersion: '1.6.5'
    })
    expect(callOf(stream, 0).args).toEqual(PYLINT_ARGS)
  })

  it('installs or updates the stub package to the latest version, without a pin', async () => {
    const { service, stream, state } = await setup()
    stream.mockImplementationOnce(async () => {
      state.sdk = '3.10.0.81573'
      return result(0)
    })
    const done = await service.install('sdk')
    expect(isOk(done) && done.value.modules[1]).toMatchObject({
      state: 'installed',
      version: '3.10.0.81573'
    })
    const { args, options, cwd } = callOf(stream, 0)
    expect(args).toEqual(SDK_ARGS)
    expect(dirname(cwd)).toBe(tmpdir())
    expect(options?.env).toEqual({ PYLINTRC: join(cwd, 'pylintrc'), PYLINTHOME: cwd })
  })

  it('reports a missing pip, then installs pip with ensurepip in the same isolation', async () => {
    const { service, python, stream } = await setup()
    stream.mockResolvedValueOnce(result(1, { stderr: `${python}: No module named pip\r\n` }))
    const install = await service.install('sdk')
    expect(!isOk(install) && install.code).toBe('pip_missing')
    const pip = await service.ensurePip()
    expect(isOk(pip) && pip.value.state).toBe('incomplete')
    const { args, options, cwd } = callOf(stream, 1)
    expect(args).toEqual(['-E', '-u', '-m', 'ensurepip'])
    expect(dirname(cwd)).toBe(tmpdir())
    expect(options?.env).toEqual({ PYLINTRC: join(cwd, 'pylintrc'), PYLINTHOME: cwd })
  })

  it('maps a missing ensurepip, failed runs and timeouts to their own codes', async () => {
    const { service, stream } = await setup()
    stream.mockResolvedValueOnce(result(1, { stderr: 'python.exe: No module named ensurepip\n' }))
    expect(await service.ensurePip()).toMatchObject({ code: 'ensurepip_missing' })
    stream.mockResolvedValueOnce(result(2, { stderr: 'ERROR: No matching distribution\n' }))
    expect(await service.ensurePip()).toMatchObject({
      code: 'ensurepip_failed',
      params: { exitCode: 2 }
    })
    stream.mockResolvedValueOnce(result(1, { stdout: 'ERROR: Could not find a version\n' }))
    expect(await service.install('pylint')).toMatchObject({
      code: 'pip_failed',
      params: { exitCode: 1 }
    })
    stream.mockResolvedValueOnce(result(null, { error: 'timeout' }))
    expect(await service.install('sdk')).toMatchObject({ kind: 'unknown', code: 'pip_timeout' })
  })

  it('never runs pip unless a Python 2.7 was detected', async () => {
    const { service, remove, stream } = await setup({ version: '3.12.1' })
    expect(await service.install('pylint')).toMatchObject({ code: 'python_not_ready' })
    expect(await service.install('sdk')).toMatchObject({ code: 'python_not_ready' })
    expect(await service.ensurePip()).toMatchObject({ code: 'python_not_ready' })
    remove()
    expect(await service.install('pylint')).toMatchObject({ code: 'python_not_ready' })
    expect(stream).not.toHaveBeenCalled()
  })

  it('runs one install at a time and cancels by ending the process', async () => {
    const { service, stream } = await setup()
    let started = (): void => undefined
    const running = new Promise<void>((resolve) => (started = resolve))
    stream.mockImplementationOnce(
      (_file, _args, options) =>
        new Promise((resolve) => {
          options?.signal?.addEventListener('abort', () =>
            resolve(result(null, { error: 'failed' }))
          )
          started()
        })
    )
    const first = service.install('pylint')
    await running
    expect(await service.install('sdk')).toMatchObject({ code: 'pip_busy' })
    expect(await service.ensurePip()).toMatchObject({ code: 'pip_busy' })
    service.cancelInstall()
    expect(await first).toMatchObject({ code: 'cancelled' })
    expect(isOk(await service.install('sdk'))).toBe(true)
    expect(stream).toHaveBeenCalledTimes(2)
  })
})
