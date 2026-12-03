import { describe, expect, it, vi } from 'vitest'
import { fail, ok } from '@workbench/shared'
import type { ListenLocal } from '../../infra/http-listener'
import { createMemoryStore } from '../../infra/json-store'
import type { Logger } from '../../infra/logger'
import { agentCliPatchSchema, emptyMcpFile } from './mcp.schema'
import { createMcpService } from './mcp.service'

const silent: Logger = { debug() {}, info() {}, warn() {}, error() {} }

function setup(listen: ListenLocal = async (port) => ok({ port, close: async () => {} })) {
  const secrets = new Map<string, string>()
  const clipboard = vi.fn()
  const service = createMcpService({
    call: vi.fn() as never,
    listen,
    store: createMemoryStore(emptyMcpFile()),
    secrets: {
      get: async (key) => secrets.get(key) ?? null,
      set: async (key, value) => void secrets.set(key, value)
    },
    publish: vi.fn(),
    focusWindow: () => {},
    identity: async () => null,
    writeClipboard: clipboard,
    dirs: { home: 'C:/nowhere/home', appData: 'C:/nowhere/appdata' },
    bridge: { command: 'C:/wb.exe', args: [] },
    appVersion: '0.0.0',
    logger: silent
  })
  return { service, secrets, clipboard }
}

describe('createMcpService', () => {
  it('默认不启用；启用后监听并生成令牌', async () => {
    const { service, secrets } = setup()
    await service.start()
    expect(service.overview()).toMatchObject({ enabled: false, state: 'stopped', port: 42619 })
    expect(await service.setEnabled(true)).toMatchObject({
      state: 'running',
      url: 'http://127.0.0.1:42619/mcp'
    })
    expect(secrets.get('mcp.token')).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(await service.setEnabled(false)).toMatchObject({ state: 'stopped' })
  })

  it('端口不可用时显示原因', async () => {
    const { service } = setup(async (port) =>
      fail('invalid', '端口不可用', { code: 'port_unavailable', params: { port } })
    )
    expect(await service.setEnabled(true)).toMatchObject({
      enabled: true,
      state: 'error',
      error: { code: 'port_unavailable', params: { port: 42619 } }
    })
  })

  it('权限：默认按风险，平台写入不能直接执行', async () => {
    const { service } = setup()
    const tool = (name: string) => service.tools().find((t) => t.name === name)
    expect(tool('projects_list')).toMatchObject({ permission: 'allow', restricted: false })
    expect(tool('testing_delete')).toMatchObject({
      permission: 'ask',
      restricted: true,
      choices: ['ask', 'deny']
    })
    expect(tool('mcdk_cli')).toMatchObject({
      permission: 'ask',
      restricted: true,
      choices: ['ask', 'deny']
    })
    expect(tool('platform_reply_comment')).toMatchObject({
      permission: 'ask',
      restricted: true,
      choices: ['ask', 'deny']
    })
    expect(await service.setPermission(['platform_reply_comment'], 'allow')).toMatchObject({
      code: 'mcp_permission_invalid'
    })
    expect(await service.setPermission(['mcdk_cli'], 'allow')).toMatchObject({
      code: 'mcp_permission_invalid'
    })
    await service.setPermission(['projects_list', 'docs_read'], 'deny')
    expect(tool('docs_read')?.permission).toBe('deny')
    await service.resetPermissions()
    expect(tool('docs_read')?.permission).toBe('allow')
  })

  it('强制解禁权限：开启后解锁受限工具的 allow，关闭后自动收回为 ask', async () => {
    const { service } = setup()
    const tool = (name: string) => service.tools().find((t) => t.name === name)
    expect(service.overview().unrestricted).toBe(false)
    expect(await service.setUnrestricted(true)).toMatchObject({ unrestricted: true })
    expect(tool('mcdk_cli')?.choices).toEqual(['allow', 'ask', 'deny'])
    expect(tool('platform_apply_review')?.choices).toEqual(['allow', 'ask', 'deny'])
    expect(
      await service.setPermission(['mcdk_cli', 'platform_apply_review'], 'allow')
    ).toMatchObject({
      kind: 'ok'
    })
    expect(tool('mcdk_cli')?.permission).toBe('allow')
    expect(await service.setUnrestricted(false)).toMatchObject({ unrestricted: false })
    expect(tool('mcdk_cli')).toMatchObject({ permission: 'ask', choices: ['ask', 'deny'] })
    expect(tool('platform_apply_review')).toMatchObject({
      permission: 'ask',
      choices: ['ask', 'deny']
    })
  })

  it('复制配置时带上地址与令牌，换令牌后不同', async () => {
    const { service, clipboard } = setup()
    await service.copyConfig('http')
    const first = String(clipboard.mock.calls[0]?.[0])
    expect(JSON.parse(first).mcpServers['nemc-workbench']).toMatchObject({
      type: 'http',
      url: 'http://127.0.0.1:42619/mcp'
    })
    await service.rotateToken()
    await service.copyConfig('http')
    expect(String(clipboard.mock.calls[1]?.[0])).not.toBe(first)
    await service.copyConfig('stdio')
    expect(
      JSON.parse(String(clipboard.mock.calls[2]?.[0])).mcpServers['nemc-workbench']
    ).toMatchObject({
      command: 'C:/wb.exe',
      args: ['--mcp-stdio', '--mcp-url=http://127.0.0.1:42619/mcp']
    })
  })

  it('支持切换默认暴露模式并按域生成作用域连接地址', async () => {
    const { service } = setup()
    await service.setEnabled(true)
    expect(service.overview().exposureMode).toBe('compact')
    expect(await service.setExposureMode('full')).toMatchObject({ exposureMode: 'full' })
    expect(await service.mcpConnection({ mode: 'compact', scopes: ['studio_ui'] })).toMatchObject({
      running: true,
      url: 'http://127.0.0.1:42619/mcp?mode=compact&scope=studio_ui'
    })
    expect(await service.mcpConnection({ mode: 'compact', scopes: [] })).toMatchObject({
      running: true,
      url: 'http://127.0.0.1:42619/mcp?mode=compact'
    })
  })

  it('agentCliPatchSchema 拒绝 Windows UNC 与设备路径，放行普通绝对路径', () => {
    for (const bad of [
      '//server/share/cli.exe',
      '\\\\server\\share\\cli.exe',
      '\\\\?\\C:\\bin\\cli.exe',
      '\\\\.\\pipe\\cli'
    ]) {
      expect(agentCliPatchSchema.safeParse({ id: 'gemini', customPath: bad }).success).toBe(false)
    }
    expect(
      agentCliPatchSchema.safeParse({ id: 'gemini', customPath: 'C:\\bin\\gemini.exe' }).success
    ).toBe(true)
    expect(
      agentCliPatchSchema.safeParse({ id: 'gemini', customPath: '/usr/local/bin/gemini' }).success
    ).toBe(true)
  })
})
