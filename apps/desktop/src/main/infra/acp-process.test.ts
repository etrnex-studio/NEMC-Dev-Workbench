/** acp-process 单元测试：环境敏感变量过滤、相对 PATH 拦截、stdin EPIPE 防护与 Windows 进程树终止。 */
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isOk } from '@workbench/shared'

class FakeChild extends EventEmitter {
  readonly stdin = new PassThrough()
  readonly stdout = new PassThrough()
  readonly stderr = new PassThrough()
  readonly pid = 43210
  killed = false
  unref = vi.fn()
  kill(): boolean {
    this.killed = true
    return true
  }
}

interface SpawnRecord {
  readonly file: string
  readonly args: readonly string[]
  readonly opts: Record<string, unknown>
  readonly child: FakeChild
}

const spawns: SpawnRecord[] = []
const existingPaths = new Set<string>()

vi.mock('node:child_process', () => ({
  spawn: vi.fn((file: string, args: string[], opts: Record<string, unknown>) => {
    const child = new FakeChild()
    spawns.push({ file, args, opts, child })
    return child
  })
}))

vi.mock('node:fs/promises', () => ({
  access: vi.fn(async (file: string) => {
    if (!existingPaths.has(file)) throw new Error('ENOENT')
  }),
  constants: { F_OK: 0, X_OK: 1 }
}))

import { spawnAcpProcess } from './acp-process'

describe('spawnAcpProcess', () => {
  const savedEnv = { ...process.env }

  beforeEach(() => {
    spawns.length = 0
    existingPaths.clear()
  })

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) delete process.env[key]
    }
    Object.assign(process.env, savedEnv)
  })

  it('过滤 ELECTRON_* 与 MCP 令牌环境变量，并挂载 stdin error 防 EPIPE', async () => {
    process.env.ELECTRON_RUN_AS_NODE = '1'
    process.env.ELECTRON_NO_ATTACH_CONSOLE = '1'
    process.env.NEMC_MCP_TOKEN = 'secret-1'
    process.env.MCWB_MCP_TOKEN = 'secret-2'
    process.env.KEEP_ACP_VAR = 'ok'

    const res = await spawnAcpProcess({
      command: process.platform === 'win32' ? 'C:\\bin\\gemini.exe' : '/usr/bin/gemini',
      args: ['--acp'],
      bridgePackage: null,
      cwd: process.cwd()
    })
    expect(isOk(res)).toBe(true)
    if (!isOk(res)) return

    expect(spawns).toHaveLength(1)
    const env = (spawns[0]?.opts.env ?? {}) as Record<string, string>
    expect(env.ELECTRON_RUN_AS_NODE).toBeUndefined()
    expect(env.ELECTRON_NO_ATTACH_CONSOLE).toBeUndefined()
    expect(env.NEMC_MCP_TOKEN).toBeUndefined()
    expect(env.MCWB_MCP_TOKEN).toBeUndefined()
    expect(env.KEEP_ACP_VAR).toBe('ok')
    expect(spawns[0]?.opts.shell).toBe(false)

    // stdin 触发 EPIPE 不得导致未捕获异常。
    expect(() => spawns[0]?.child.stdin.emit('error', new Error('EPIPE'))).not.toThrow()

    res.value.kill()
    expect(spawns[0]?.child.killed).toBe(true)
    if (process.platform === 'win32') {
      expect(spawns[1]?.file).toBe('taskkill')
      expect(spawns[1]?.args).toEqual(['/PID', '43210', '/T', '/F'])
      expect(spawns[1]?.opts.shell).toBe(false)
    }
  })

  it('在 PATH 查找时忽略相对路径项（例如 .）', async () => {
    const pathKey = Object.keys(process.env).find((k) => k.toLowerCase() === 'path') ?? 'PATH'
    process.env[pathKey] = '.'
    existingPaths.add(process.platform === 'win32' ? 'node.exe' : 'npx')

    const res = await spawnAcpProcess({
      command: null,
      args: [],
      bridgePackage: '@agentclientprotocol/codex-acp',
      cwd: process.cwd()
    })
    expect(isOk(res)).toBe(false)
    if (!isOk(res)) expect(res.code).toBe('agent_acp_not_found')
  })

  it('无 command 与 bridgePackage 时返回 agent_acp_not_found', async () => {
    const res = await spawnAcpProcess({
      command: null,
      args: [],
      bridgePackage: null,
      cwd: process.cwd()
    })
    expect(isOk(res)).toBe(false)
    if (!isOk(res)) expect(res.code).toBe('agent_acp_not_found')
  })
})
