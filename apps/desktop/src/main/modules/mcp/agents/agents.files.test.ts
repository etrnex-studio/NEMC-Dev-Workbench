import { describe, expect, it } from 'vitest'
import { jsonStatus, jsonWith, tomlStatus, tomlWith } from './agents.files'

const server = {
  url: 'http://127.0.0.1:42619/mcp',
  token: 'tok-1_A',
  bridge: { command: 'C:/wb.exe', args: [] }
}
const entry = { type: 'http', url: server.url, headers: { Authorization: 'Bearer tok-1_A' } }

describe('JSON 配置', () => {
  it('写入时保留其他内容与键的位置', () => {
    const text = JSON.stringify({ theme: 'dark', mcpServers: { other: { command: 'x' } }, z: 1 })
    const next = jsonWith(text, 'f.json', { key: 'mcpServers', entry })
    expect(next.kind).toBe('ok')
    const parsed = JSON.parse(next.kind === 'ok' ? (next.value ?? '') : '')
    expect(Object.keys(parsed)).toEqual(['theme', 'mcpServers', 'z'])
    expect(parsed.mcpServers).toEqual({ other: { command: 'x' }, 'nemc-workbench': entry })
  })

  it('文件为空或不存在时新建', () => {
    const next = jsonWith('', 'f.json', { key: 'servers', entry })
    expect(next.kind === 'ok' && JSON.parse(next.value ?? '')).toEqual({
      servers: { 'nemc-workbench': entry }
    })
  })

  it('含注释时拒绝改写，无效时报告无效', () => {
    expect(jsonWith('{ // note\n "a": 1 }', 'f.json', { key: 'mcpServers', entry })).toMatchObject({
      code: 'agent_config_comments'
    })
    expect(jsonWith('[1, 2]', 'f.json', { key: 'mcpServers', entry })).toMatchObject({
      code: 'agent_config_invalid'
    })
  })

  it('移除条目；没有时不改文件', () => {
    const text = JSON.stringify({ mcpServers: { 'nemc-workbench': entry, other: {} } })
    const next = jsonWith(text, 'f.json', { key: 'mcpServers', entry: null })
    expect(next.kind === 'ok' && JSON.parse(next.value ?? '')).toEqual({
      mcpServers: { other: {} }
    })
    expect(jsonWith('{}', 'f.json', { key: 'mcpServers', entry: null })).toEqual({
      kind: 'ok',
      value: null
    })
  })

  it('状态：未写入、已写入、令牌变化后过期；含注释的文件也能读', () => {
    expect(jsonStatus('', 'mcpServers', entry)).toBe('absent')
    const installed = `// c\n${JSON.stringify({ mcpServers: { 'nemc-workbench': { ...entry, extra: 1 } } })}`
    expect(jsonStatus(installed, 'mcpServers', entry)).toBe('installed')
    const stale = JSON.stringify({ mcpServers: { 'nemc-workbench': { ...entry, url: 'x' } } })
    expect(jsonStatus(stale, 'mcpServers', entry)).toBe('outdated')
  })
})

describe('Codex 的 TOML', () => {
  const other = '[mcp_servers.other]\ncommand = "x"\n'

  it('追加到末尾，其他表不动', () => {
    const next = tomlWith(`model = "o"\n\n${other}`, server) ?? ''
    expect(next).toBe(
      `model = "o"\n\n${other}\n[mcp_servers.nemc-workbench]\nurl = "${server.url}"\nhttp_headers = { Authorization = "Bearer tok-1_A" }\n`
    )
    expect(tomlStatus(next, server)).toBe('installed')
    expect(tomlStatus(next, { ...server, token: 'new' })).toBe('outdated')
  })

  it('替换已有的表与它的子表，保留 CRLF', () => {
    const old = `[mcp_servers.nemc-workbench]\r\nurl = "old"\r\n[mcp_servers.nemc-workbench.env]\r\nA = "1"\r\n${other.replace(/\n/g, '\r\n')}`
    const next = tomlWith(old, server) ?? ''
    expect(next).not.toContain('old')
    expect(next).not.toContain('A = "1"')
    expect(next).toContain('[mcp_servers.other]\r\n')
    expect(next.match(/nemc-workbench/g)).toHaveLength(1)
  })

  it('移除；没有时返回 null', () => {
    const installed = tomlWith(other, server) ?? ''
    expect(tomlWith(installed, null)).toBe(other)
    expect(tomlWith(other, null)).toBeNull()
    expect(tomlStatus(other, server)).toBe('absent')
  })

  it('支持单引号表头且不把多行数组里以 [ 开头的行误判为新表头', () => {
    const singleQuoted = [
      "[mcp_servers.'nemc-workbench']",
      'url = "old"',
      'args = [',
      '  ["--foo", "bar"],',
      '  [1, 2]',
      ']',
      "[mcp_servers.'nemc-workbench'.env]",
      'X = "1"',
      '',
      '[mcp_servers.other]',
      'command = "x"',
      ''
    ].join('\n')

    expect(tomlStatus(singleQuoted, server)).toBe('outdated')
    const replaced = tomlWith(singleQuoted, server) ?? ''
    expect(replaced).not.toContain('--foo')
    expect(replaced).not.toContain('X = "1"')
    expect(replaced).toContain('[mcp_servers.other]\ncommand = "x"')
    expect(tomlStatus(replaced, server)).toBe('installed')

    const removed = tomlWith(singleQuoted, null) ?? ''
    expect(removed).toBe('[mcp_servers.other]\ncommand = "x"\n')
  })
})
