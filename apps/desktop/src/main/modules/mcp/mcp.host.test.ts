import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { ok } from '@workbench/shared'
import type { McpPermission } from '../../../shared/dto/mcp'
import type { Logger } from '../../infra/logger'
import { createApprovals } from './mcp.approval'
import { createToolHost } from './mcp.host'
import { defineTool } from './tools'

const silent: Logger = { debug() {}, info() {}, warn() {}, error() {} }

const reply = defineTool({
  name: 'reply',
  group: 'platform',
  risk: 'platform',
  title: '回复',
  description: '回复一条反馈',
  input: { id: z.string().describe('反馈 ID'), content: z.string().min(1) },
  run: async (args) => ok({ sent: args.content })
})

const read = defineTool({
  name: 'read',
  group: 'projects',
  risk: 'read',
  title: '读取',
  description: '读取',
  input: {},
  run: async () => ok('文本')
})

function setup(permissions: Record<string, McpPermission>, unrestricted = false) {
  const changed = vi.fn()
  const record = vi.fn()
  const account = { platformKey: 'a'.repeat(64), name: '甲' }
  const approvals = createApprovals({ changed, focus: () => {}, timeoutMs: 1000, limit: 2 })
  const host = createToolHost({
    tools: [reply, read],
    permission: (tool) => permissions[tool.name] ?? 'allow',
    unrestricted: () => unrestricted,
    approvals,
    identity: async () => ({ ...account }),
    ctx: { call: vi.fn() as never },
    record,
    logger: silent
  })
  return { host, approvals, changed, record, account }
}

const call = (name: string, args: unknown) => ({
  name,
  args,
  client: { name: 'agent', version: '1' }
})

describe('createToolHost', () => {
  it('停用的工具不出现在列表里，调用时说明已停用', async () => {
    const { host } = setup({ reply: 'deny' })
    expect(host.list().map((t) => t.name)).toEqual(['read'])
    expect(await host.call(call('reply', { id: '1', content: 'x' }))).toMatchObject({
      isError: true
    })
    expect(await host.call(call('nope', {}))).toBeNull()
  })

  it('描述带 JSON Schema 与只读提示', () => {
    const { host } = setup({})
    const [first, second] = host.list()
    expect(first?.inputSchema).toMatchObject({
      type: 'object',
      properties: { id: { type: 'string', description: '反馈 ID' } },
      required: ['id', 'content']
    })
    expect(first?.inputSchema).not.toHaveProperty('$schema')
    expect(second?.annotations).toEqual({ readOnlyHint: true })
  })

  it('参数不合法时说明原因，不执行', async () => {
    const { host } = setup({})
    const result = await host.call(call('reply', { id: '1', content: '' }))
    expect(result).toMatchObject({ isError: true })
    expect(JSON.stringify(result)).toContain('content')
  })

  it('需要确认时等用户允许或拒绝', async () => {
    const { host, approvals, changed } = setup({ reply: 'ask' })
    const pending = host.call(call('reply', { id: '7', content: '谢谢' }))
    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(1))
    const [view] = approvals.pending()
    expect(view).toMatchObject({
      tool: 'reply',
      client: 'agent',
      account: '甲',
      args: [
        { key: 'id', value: '7' },
        { key: 'content', value: '谢谢' }
      ]
    })
    approvals.answer(view?.id ?? '', true)
    expect(await pending).toMatchObject({ content: [{ text: '{\n  "sent": "谢谢"\n}' }] })
    expect(changed).toHaveBeenLastCalledWith([])

    const denied = host.call(call('reply', { id: '7', content: '再见' }))
    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(1))
    approvals.clear()
    expect(await denied).toMatchObject({ isError: true })
  })

  it('确认期间切换了账号时不执行，记为账号已切换', async () => {
    const { host, approvals, record, account } = setup({ reply: 'ask' })
    const pending = host.call(call('reply', { id: '7', content: '谢谢' }))
    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(1))
    Object.assign(account, { platformKey: 'b'.repeat(64), name: '乙' })
    approvals.answer(approvals.pending()[0]?.id ?? '', true)
    const result = await pending
    expect(result).toMatchObject({ isError: true })
    expect(JSON.stringify(result)).not.toContain('sent')
    expect(record).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'accountChanged' }))
  })

  it('等待确认超时或排队过多时不执行', async () => {
    vi.useFakeTimers()
    try {
      const { host } = setup({ reply: 'ask' })
      const args = { id: '1', content: 'x' }
      const first = host.call(call('reply', args))
      const second = host.call(call('reply', args))
      expect(JSON.stringify(await host.call(call('reply', args)))).toContain('多个调用')
      await vi.advanceTimersByTimeAsync(1000)
      expect(JSON.stringify(await first)).toContain('超时')
      expect(JSON.stringify(await second)).toContain('超时')
    } finally {
      vi.useRealTimers()
    }
  })

  it('强制解禁权限开启时跳过主界面确认弹窗，但停用的工具仍然禁止', async () => {
    const { host, approvals } = setup({ reply: 'ask', read: 'deny' }, true)
    const okRes = await host.call(call('reply', { id: '9', content: '直接执行' }))
    expect(approvals.pending()).toHaveLength(0)
    expect(okRes).toMatchObject({ content: [{ text: '{\n  "sent": "直接执行"\n}' }] })
    expect(await host.call(call('read', {}))).toMatchObject({ isError: true })
  })
})

describe('调用记录', () => {
  it('记下工具、调用方与结果，不记参数', async () => {
    const { host, record } = setup({ reply: 'deny' })
    await host.call(call('reply', { id: '1', content: 'x' }))
    await host.call(call('read', {}))
    expect(record.mock.calls.map(([entry]) => [entry.tool, entry.client, entry.outcome])).toEqual([
      ['reply', 'agent', 'disabled'],
      ['read', 'agent', 'ok']
    ])
    expect(JSON.stringify(record.mock.calls)).not.toContain('content')
  })
})
