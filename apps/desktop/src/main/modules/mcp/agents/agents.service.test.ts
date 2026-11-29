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
})
