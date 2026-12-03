import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createAgentsService } from './agents.service'

let root = ''

async function setup() {
  root = await mkdtemp(join(tmpdir(), 'nw-agents-'))
  const dirs = { home: join(root, 'home'), appData: join(root, 'appdata') }
  let token = 't1'
  const service = createAgentsService({
    dirs,
    server: async () => ({
      url: 'http://127.0.0.1:42619/mcp',
      token,
      bridge: { command: 'C:/Program Files/NEMC Workbench/NEMC Workbench.exe', args: [] }
    })
  })
  return { service, dirs, setToken: (next: string) => (token = next) }
}

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('createAgentsService', () => {
  it('按配置目录判断是否装了 Agent', async () => {
    const { service, dirs } = await setup()
    await mkdir(join(dirs.home, '.cursor'), { recursive: true })
    const list = await service.list()
    expect(list.find((a) => a.id === 'cursor')).toMatchObject({ detected: true, status: 'absent' })
    expect(list.find((a) => a.id === 'codex')).toMatchObject({ detected: false })
  })

  it('写入、令牌变化后过期、移除', async () => {
    const { service, dirs, setToken } = await setup()
    const file = join(dirs.home, '.cursor', 'mcp.json')
    await mkdir(join(dirs.home, '.cursor'), { recursive: true })
    await writeFile(file, JSON.stringify({ mcpServers: { keep: { url: 'x' } } }))
    const installed = await service.install('cursor')
    expect(installed.kind === 'ok' && installed.value.find((a) => a.id === 'cursor')?.status).toBe(
      'installed'
    )
    expect(JSON.parse(await readFile(file, 'utf8')).mcpServers).toMatchObject({
      keep: { url: 'x' },
      'nemc-workbench': {
        url: 'http://127.0.0.1:42619/mcp',
        headers: { Authorization: 'Bearer t1' }
      }
    })
    setToken('t2')
    expect((await service.list()).find((a) => a.id === 'cursor')?.status).toBe('outdated')
    await service.remove('cursor')
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ mcpServers: { keep: { url: 'x' } } })
  })

  it('Codex 写进 config.toml；配置目录不存在时一并创建', async () => {
    const { service, dirs } = await setup()
    await service.install('codex')
    const text = await readFile(join(dirs.home, '.codex', 'config.toml'), 'utf8')
    expect(text).toContain('[mcp_servers.nemc-workbench]')
    expect(text).toContain('Bearer t1')
  })

  it('Claude Desktop 写入启动工作台自带桥的命令，令牌在环境变量里', async () => {
    const { service, dirs } = await setup()
    await mkdir(join(dirs.appData, 'Claude'), { recursive: true })
    const result = await service.install('claude-desktop')
    expect(
      result.kind === 'ok' && result.value.find((a) => a.id === 'claude-desktop')
    ).toMatchObject({
      transport: 'stdio',
      status: 'installed'
    })
    const file = join(dirs.appData, 'Claude', 'claude_desktop_config.json')
    expect(JSON.parse(await readFile(file, 'utf8')).mcpServers['nemc-workbench']).toEqual({
      command: 'C:/Program Files/NEMC Workbench/NEMC Workbench.exe',
      args: ['--mcp-stdio', '--mcp-url=http://127.0.0.1:42619/mcp'],
      env: { NEMC_MCP_TOKEN: 't1' }
    })
  })

  it('Antigravity 检测 ~/.gemini/antigravity 并写入 ~/.gemini/config/mcp_config.json', async () => {
    const { service, dirs } = await setup()
    await mkdir(join(dirs.home, '.gemini', 'antigravity'), { recursive: true })
    expect((await service.list()).find((a) => a.id === 'antigravity')).toMatchObject({
      detected: true,
      status: 'absent',
      transport: 'http'
    })
    const installed = await service.install('antigravity')
    expect(
      installed.kind === 'ok' && installed.value.find((a) => a.id === 'antigravity')?.status
    ).toBe('installed')
    const file = join(dirs.home, '.gemini', 'config', 'mcp_config.json')
    expect(JSON.parse(await readFile(file, 'utf8')).mcpServers['nemc-workbench']).toEqual({
      url: 'http://127.0.0.1:42619/mcp',
      headers: { Authorization: 'Bearer t1' }
    })
  })

  it('不认识的 Agent', async () => {
    const { service } = await setup()
    expect(await service.install('nope')).toMatchObject({ code: 'unknown_agent' })
  })

  it('Antigravity CLI（agy）探测、一键写入并标记 CLI、自定义路径与切换默认项', async () => {
    root = await mkdtemp(join(tmpdir(), 'nw-agents-cli-'))
    const dirs = { home: join(root, 'home'), appData: join(root, 'appdata') }
    await mkdir(join(dirs.home, '.gemini', 'antigravity'), { recursive: true })
    await mkdir(join(dirs.home, '.claude'), { recursive: true })
    const located: Record<string, string> = {
      agy: 'C:/Antigravity/bin/agy.exe',
      claude: 'C:/Claude/claude.exe'
    }
    const service = createAgentsService({
      dirs,
      server: async () => ({
        url: 'http://127.0.0.1:42619/mcp',
        token: 't1',
        bridge: { command: 'C:/wb.exe', args: [] }
      }),
      cliProber: {
        locate: async (cmds) => located[cmds[0] ?? ''] ?? null,
        probeVersion: async (file) => (file.includes('agy') ? 'agy 2.1.0' : 'claude 1.9.0')
      }
    })

    const initial = await service.list()
    expect(initial.find((a) => a.id === 'antigravity')?.cli).toMatchObject({
      command: 'agy',
      detectedPath: 'C:/Antigravity/bin/agy.exe',
      marked: false,
      isDefault: false
    })
    expect(initial.find((a) => a.id === 'cursor')?.cli).toBeNull()

    const markedAgy = await service.installAndMark('antigravity')
    expect(
      markedAgy.kind === 'ok' && markedAgy.value.find((a) => a.id === 'antigravity')
    ).toMatchObject({
      status: 'installed',
      cli: { marked: true, isDefault: true, version: 'agy 2.1.0' }
    })

    const markedClaude = await service.installAndMark('claude-code')
    expect(
      markedClaude.kind === 'ok' && markedClaude.value.find((a) => a.id === 'claude-code')?.cli
    ).toMatchObject({
      marked: true,
      isDefault: false,
      version: 'claude 1.9.0'
    })

    const switched = await service.setCli({
      id: 'claude-code',
      isDefault: true,
      customPath: 'D:/custom/claude.exe'
    })
    expect(
      switched.kind === 'ok' && switched.value.find((a) => a.id === 'claude-code')?.cli
    ).toMatchObject({
      isDefault: true,
      customPath: 'D:/custom/claude.exe',
      resolvedPath: 'D:/custom/claude.exe'
    })
    expect(
      switched.kind === 'ok' && switched.value.find((a) => a.id === 'antigravity')?.cli?.isDefault
    ).toBe(false)

    expect(await service.setCli({ id: 'cursor', marked: true })).toMatchObject({
      code: 'agent_cli_unsupported'
    })
    expect(await service.probeCli('cursor')).toMatchObject({
      code: 'agent_cli_unsupported'
    })
  })

  it('并发写入共用同一配置文件的 cursor 与 cursor-agent 时按路径串行不冲突', async () => {
    const { service, dirs } = await setup()
    const file = join(dirs.home, '.cursor', 'mcp.json')
    await mkdir(join(dirs.home, '.cursor'), { recursive: true })
    await writeFile(file, JSON.stringify({ mcpServers: { keep: { url: 'x' } } }))

    const [r1, r2] = await Promise.all([service.install('cursor'), service.install('cursor-agent')])
    expect(r1.kind).toBe('ok')
    expect(r2.kind).toBe('ok')
    expect(JSON.parse(await readFile(file, 'utf8')).mcpServers).toMatchObject({
      keep: { url: 'x' },
      'nemc-workbench': { url: 'http://127.0.0.1:42619/mcp' }
    })
  })
})
