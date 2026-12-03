/** agents.cli-probe 单元测试：相对 PATH 过滤、Windows 仅查 node.exe 与无 shell 版本探测。 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, win32 } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCliProber } from './agents.cli-probe'

const dirsToClean: string[] = []
afterEach(async () => {
  while (dirsToClean.length > 0) {
    const dir = dirsToClean.pop()
    if (dir) await rm(dir, { recursive: true, force: true })
  }
})

describe('createCliProber', () => {
  it('忽略相对 PATH 目录（如 .），并在 Windows 下查找 node 时仅允许 node.exe', async () => {
    const present = new Set(['C:\\Tools\\node.cmd', 'C:\\Node\\node.exe', '.\\gemini.exe'])
    const prober = createCliProber({
      platform: 'win32',
      env: { PATH: '.;relative\\bin;C:\\Tools;C:\\Node' },
      exists: async (file) => present.has(file),
      run: vi.fn()
    })

    expect(await prober.locate(['gemini'], [])).toBeNull()
    expect(await prober.locate(['node'], [])).toBe('C:\\Node\\node.exe')
  })

  it('Windows 上对 .cmd 包装脚本解析 JS 入口后经 node.exe 探测版本', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'nw-cli-probe-'))
    dirsToClean.push(dir)
    const entry = join(dir, 'cli.js')
    const shim = join(dir, 'claude.cmd')
    const nodeExe = win32.join(dir, 'node.exe')
    await writeFile(entry, 'console.log("1.0")')
    await writeFile(shim, '@echo off\r\n"%_prog%" "%dp0%\\cli.js" %*\r\n')
    await writeFile(join(dir, 'node.exe'), '')

    const run = vi.fn(async () => ({
      code: 0,
      stdout: 'claude  2.3.4\n',
      stderr: '',
      error: null
    }))
    const prober = createCliProber({
      platform: 'win32',
      env: { PATH: dir },
      exists: async (f) => f === shim || f === nodeExe,
      run
    })

    const version = await prober.probeVersion(shim, ['--version'])
    expect(version).toBe('claude 2.3.4')
    expect(run).toHaveBeenCalledWith(nodeExe, [entry, '--version'], { timeoutMs: 4_000 })
  })

  it('POSIX 下过滤相对 PATH 并截断超长版本文本', async () => {
    const run = vi.fn(async () => ({
      code: 0,
      stdout: `agent-cli ${'9'.repeat(60)}\n`,
      stderr: '',
      error: null
    }))
    const prober = createCliProber({
      platform: 'linux',
      env: { PATH: '.:/usr/local/bin' },
      exists: async (f) => f === '/usr/local/bin/agy',
      run
    })

    expect(await prober.locate(['agy'], [])).toBe('/usr/local/bin/agy')
    const version = await prober.probeVersion('/usr/local/bin/agy', ['--version'])
    expect(version?.length).toBe(48)
    expect(version?.endsWith('…')).toBe(true)
  })
})
