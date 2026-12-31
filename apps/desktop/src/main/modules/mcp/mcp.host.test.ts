import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { fail, ok } from '@workbench/shared'
import type { McpPermission } from '../../../shared/dto/mcp'
import type { Logger } from '../../infra/logger'
import { createApprovals } from './mcp.approval'
import { createToolHost } from './mcp.host'
import { buildPluginMcpTools } from './mcp.plugins'
import type { McpPluginToolDescriptor } from './mcp.ports'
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

  it('等待确认期间权限改为 deny 时，即使点击允许也不会执行工具（防 TOCTOU）', async () => {
    const perms: Record<string, McpPermission> = { reply: 'ask' }
    const { host, approvals, record } = setup(perms)
    const pending = host.call(call('reply', { id: '11', content: '敏感消息' }))
    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(1))

    perms.reply = 'deny'
    approvals.answer(approvals.pending()[0]?.id ?? '', true)
    const result = await pending
    expect(result).toMatchObject({ isError: true })
    expect(JSON.stringify(result)).toContain('停用')
    expect(JSON.stringify(result)).not.toContain('sent')
    expect(record).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'disabled' }))
  })

  it('approvals.cancelForTool 仅拒绝指定工具的等待请求，不影响其他工具', async () => {
    const { host, approvals } = setup({ reply: 'ask', read: 'ask' })
    const pReply = host.call(call('reply', { id: '1', content: 'a' }))
    const pRead = host.call(call('read', {}))
    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(2))

    approvals.cancelForTool('reply')
    expect(await pReply).toMatchObject({ isError: true })
    expect(approvals.pending().map((v) => v.tool)).toEqual(['read'])

    approvals.answer(approvals.pending()[0]?.id ?? '', true)
    expect(await pRead).toMatchObject({ content: [{ text: '文本' }] })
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

describe('分面暴露与双元工具', () => {
  const statusTool = defineTool({
    name: 'workbench_status',
    group: 'workbench',
    risk: 'read',
    title: '工作台状态',
    description: '查询工作台状态',
    input: {},
    run: async () => ok({ ready: true })
  })
  const uiTool = defineTool({
    name: 'studio_ui_inspect',
    group: 'studio_ui',
    risk: 'read',
    title: '检查 UI',
    description: '检查 JSON UI 节点树',
    input: { tabId: z.string().min(1) },
    run: async (a) => ok({ tabId: a.tabId })
  })

  function setupScoped(permissions: Record<string, McpPermission> = {}) {
    const changed = vi.fn()
    const record = vi.fn()
    const account = { platformKey: 'a'.repeat(64), name: '甲' }
    const approvals = createApprovals({ changed, focus: () => {}, timeoutMs: 1000, limit: 2 })
    const host = createToolHost({
      tools: [statusTool, uiTool, reply, read],
      permission: (tool) => permissions[tool.name] ?? 'allow',
      exposureMode: () => 'compact',
      approvals,
      identity: async () => ({ ...account }),
      ctx: { call: vi.fn() as never },
      record,
      logger: silent
    })
    return { host, approvals, record }
  }

  it('compact / compact+scope / full 按会话返回不同工具集', () => {
    const { host } = setupScoped()
    expect(host.list({ client: null, protocolVersion: null }).map((t) => t.name)).toEqual([
      'workbench_status',
      'workbench_tools_discover',
      'workbench_tool_invoke'
    ])
    expect(
      host
        .list({
          client: null,
          protocolVersion: null,
          query: { mode: 'compact', scope: 'studio_ui' }
        })
        .map((t) => t.name)
    ).toEqual(['studio_ui_inspect', 'workbench_tools_discover', 'workbench_tool_invoke'])
    expect(
      host.list({ client: null, protocolVersion: null, query: { mode: 'full' } }).map((t) => t.name)
    ).toEqual(['workbench_status', 'studio_ui_inspect', 'reply', 'read'])
  })

  it('workbench_tools_discover 隐藏 deny 工具并支持按 detail 查完整 Schema', async () => {
    const { host } = setupScoped({ reply: 'deny' })
    const listRes = await host.call(call('workbench_tools_discover', { query: 'ui' }))
    const listText = (listRes?.content[0] as { text: string }).text
    expect(listText).toContain('studio_ui_inspect')
    expect(listText).not.toContain('"reply"')

    const detailRes = await host.call(
      call('workbench_tools_discover', { detail: ['studio_ui_inspect', 'reply'] })
    )
    const detailData = JSON.parse((detailRes?.content[0] as { text: string }).text) as {
      details: Array<{ name: string; available: boolean; inputSchema?: unknown }>
    }
    expect(detailData.details[0]).toMatchObject({ name: 'studio_ui_inspect', available: true })
    expect(detailData.details[0]?.inputSchema).toBeDefined()
    expect(detailData.details[1]).toMatchObject({ name: 'reply', available: false })
  })

  it('workbench_tool_invoke 禁止自递归并严格走 ask 审批与真实工具名审计', async () => {
    const { host, approvals, record } = setupScoped({ reply: 'ask' })
    const selfRes = await host.call(
      call('workbench_tool_invoke', { tool: 'workbench_tool_invoke', arguments: {} })
    )
    expect(selfRes).toMatchObject({ isError: true })

    const pending = host.call(
      call('workbench_tool_invoke', { tool: 'reply', arguments: { id: '3', content: '你好' } })
    )
    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(1))
    expect(approvals.pending()[0]).toMatchObject({ tool: 'reply', risk: 'platform' })
    approvals.answer(approvals.pending()[0]?.id ?? '', true)
    expect(await pending).toMatchObject({ content: [{ text: '{\n  "sent": "你好"\n}' }] })
    expect(record).toHaveBeenLastCalledWith(
      expect.objectContaining({ tool: 'reply', outcome: 'ok' })
    )
  })

  it('防工具爆炸：10 插件 100 工具在 compact 仅直出 4 项，命名空间 scope 精确过滤，裸 scope=plugins 限 16 个 core', () => {
    const projectsTool = defineTool({
      name: 'projects_list',
      group: 'projects',
      risk: 'read',
      title: '项目列表',
      description: '列出项目',
      input: {},
      run: async () => ok([])
    })
    const descriptors: McpPluginToolDescriptor[] = []
    const pluginIds = [
      'alpha',
      'beta',
      'gamma',
      'delta',
      'epsilon',
      'zeta',
      'eta',
      'theta',
      'iota',
      'kappa'
    ]
    for (const pid of pluginIds) {
      for (let i = 0; i < 10; i++) {
        descriptors.push({
          name: `plugin_${pid}_t${i}`,
          pluginId: pid,
          pluginName: pid.toUpperCase(),
          pluginHasGroups: pid === 'beta',
          ...(pid === 'beta'
            ? {
                pluginGroupId: i < 4 ? 'g1' : 'g2',
                pluginGroupTitle: i < 4 ? '分组 1' : '分组 2',
                pluginGroupOrder: i < 4 ? 0 : 1
              }
            : {}),
          pluginTier: i === 0 ? 'core' : 'extended',
          title: `${pid} tool ${i}`,
          description: `desc ${i}`,
          risk: 'read',
          inputSchema: { type: 'object', properties: {} }
        })
      }
    }
    const host = createToolHost({
      tools: [statusTool, projectsTool, uiTool],
      dynamicTools: () =>
        buildPluginMcpTools(
          { listDynamicTools: () => descriptors, callDynamicTool: async () => ok('ok') },
          new Set(['workbench_status', 'projects_list', 'studio_ui_inspect'])
        ),
      permission: () => 'allow',
      exposureMode: () => 'compact',
      approvals: createApprovals({
        changed: () => undefined,
        focus: () => undefined,
        timeoutMs: 1000,
        limit: 2
      }),
      identity: async () => null,
      ctx: { call: vi.fn() as never },
      record: vi.fn(),
      logger: silent
    })

    // compact 无 scope：精确 4 个工具
    expect(host.list({ client: null, protocolVersion: null }).map((t) => t.name)).toEqual([
      'workbench_status',
      'projects_list',
      'workbench_tools_discover',
      'workbench_tool_invoke'
    ])

    // scope=plugin:alpha：仅 alpha 的 10 个工具 + 2 元工具
    const alphaList = host
      .list({
        client: null,
        protocolVersion: null,
        query: { mode: 'compact', scope: 'plugin:alpha' }
      })
      .map((t) => t.name)
    expect(alphaList).toHaveLength(12)
    expect(alphaList.slice(0, 10).every((n) => n.startsWith('plugin_alpha_'))).toBe(true)

    // scope=plugin:beta:g1：仅 beta 的 g1 4 个工具 + 2 元工具
    const betaG1 = host
      .list({
        client: null,
        protocolVersion: null,
        query: { mode: 'compact', scope: 'plugin:beta:g1' }
      })
      .map((t) => t.name)
    expect(betaG1).toEqual([
      'plugin_beta_t0',
      'plugin_beta_t1',
      'plugin_beta_t2',
      'plugin_beta_t3',
      'workbench_tools_discover',
      'workbench_tool_invoke'
    ])

    // 裸 scope=plugins：100 个工具（10 core + 90 extended）仅直出 10 core + 2 元工具
    const barePlugins = host
      .list({
        client: null,
        protocolVersion: null,
        query: { mode: 'compact', scope: 'plugins' }
      })
      .map((t) => t.name)
    expect(barePlugins).toHaveLength(12)
    expect(barePlugins.slice(0, 10).every((n) => n.endsWith('_t0'))).toBe(true)
  })
})

describe('defineTool 前置校验与审批摘要钩子', () => {
  it('refine 失败在确认弹窗之前拦截，approvals.pending 保持为空且记为 invalid', async () => {
    const runSpy = vi.fn(async () => ok('done'))
    const gated = defineTool({
      name: 'gated_refine',
      group: 'platform',
      risk: 'platform',
      title: '跨字段校验工具',
      description: '验证 refine 在审批前拦截',
      input: {
        action: z.enum(['join', 'cancel']),
        discount: z.number().int().optional()
      },
      refine(args, ctx) {
        if (args.action === 'join' && args.discount === undefined) {
          ctx.addIssue({ code: 'custom', path: ['discount'], message: 'join 时必须传 discount' })
        }
      },
      run: runSpy
    })
    const changed = vi.fn()
    const record = vi.fn()
    const approvals = createApprovals({ changed, focus: () => {}, timeoutMs: 1000, limit: 2 })
    const host = createToolHost({
      tools: [gated],
      permission: () => 'ask',
      approvals,
      identity: async () => ({ platformKey: 'a'.repeat(64), name: '甲' }),
      ctx: { call: vi.fn() as never },
      record,
      logger: silent
    })

    const res = await host.call(call('gated_refine', { action: 'join' }))
    expect(res).toMatchObject({ isError: true })
    expect(JSON.stringify(res)).toContain('discount')
    expect(approvals.pending()).toHaveLength(0)
    expect(changed).not.toHaveBeenCalled()
    expect(runSpy).not.toHaveBeenCalled()
    expect(record).toHaveBeenLastCalledWith(
      expect.objectContaining({ tool: 'gated_refine', outcome: 'invalid' })
    )
  })

  it('preflight 返回 invalid 或非 invalid 失败时均在弹窗前拦截，分别记为 invalid 与 failed', async () => {
    const runSpy = vi.fn(async (_prepared?: unknown) => ok('done'))
    const preflighted = defineTool({
      name: 'preflight_tool',
      group: 'platform',
      risk: 'platform',
      title: '异步前置校验工具',
      description: '验证 preflight 在审批前拦截并传 prepared 给 run',
      input: { mode: z.enum(['bad', 'fail', 'good']) },
      async preflight(args) {
        if (args.mode === 'bad') return fail('invalid', '字段不合法', { code: 'invalid_request' })
        if (args.mode === 'fail') return fail('rejected', '远端上下文失败', { code: 'error' })
        return ok({ summary: '已准备' })
      },
      formatApprovalArgs(_args, prepared) {
        return [{ key: 'summary', value: prepared.summary }]
      },
      run: async (_args, _ctx, prepared) => {
        runSpy(prepared)
        return ok(prepared)
      }
    })
    const changed = vi.fn()
    const record = vi.fn()
    const approvals = createApprovals({ changed, focus: () => {}, timeoutMs: 1000, limit: 2 })
    const host = createToolHost({
      tools: [preflighted],
      permission: () => 'ask',
      approvals,
      identity: async () => ({ platformKey: 'a'.repeat(64), name: '甲' }),
      ctx: { call: vi.fn() as never },
      record,
      logger: silent
    })

    const badRes = await host.call(call('preflight_tool', { mode: 'bad' }))
    expect(badRes).toMatchObject({ isError: true })
    expect(approvals.pending()).toHaveLength(0)
    expect(record).toHaveBeenLastCalledWith(
      expect.objectContaining({ tool: 'preflight_tool', outcome: 'invalid' })
    )

    const failRes = await host.call(call('preflight_tool', { mode: 'fail' }))
    expect(failRes).toMatchObject({ isError: true })
    expect(approvals.pending()).toHaveLength(0)
    expect(record).toHaveBeenLastCalledWith(
      expect.objectContaining({ tool: 'preflight_tool', outcome: 'failed' })
    )
    expect(runSpy).not.toHaveBeenCalled()

    const pending = host.call(call('preflight_tool', { mode: 'good' }))
    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(1))
    expect(approvals.pending()[0]?.args).toEqual([{ key: 'summary', value: '已准备' }])
    approvals.answer(approvals.pending()[0]?.id ?? '', true)
    expect(await pending).toMatchObject({ content: [{ text: '{\n  "summary": "已准备"\n}' }] })
    expect(runSpy).toHaveBeenCalledWith({ summary: '已准备' })
  })

  it('preflight 期间切换账号在免弹窗与弹窗模式下均拦截为 accountChanged', async () => {
    const account = { platformKey: 'a'.repeat(64), name: '甲' }
    const runSpy = vi.fn(async () => ok('done'))
    const switching = defineTool({
      name: 'preflight_switch',
      group: 'platform',
      risk: 'platform',
      title: '切换账号预检测试',
      description: '验证 preflight 期间切号防 TOCTOU',
      input: {},
      async preflight() {
        Object.assign(account, { platformKey: 'b'.repeat(64), name: '乙' })
        return ok({ prepared: true })
      },
      run: runSpy
    })
    const record = vi.fn()
    const approvals = createApprovals({
      changed: () => {},
      focus: () => {},
      timeoutMs: 1000,
      limit: 2
    })
    const host = createToolHost({
      tools: [switching],
      permission: () => 'allow',
      approvals,
      identity: async () => ({ ...account }),
      ctx: { call: vi.fn() as never },
      record,
      logger: silent
    })

    const res = await host.call(call('preflight_switch', {}))
    expect(res).toMatchObject({ isError: true })
    expect(runSpy).not.toHaveBeenCalled()
    expect(record).toHaveBeenLastCalledWith(
      expect.objectContaining({ tool: 'preflight_switch', outcome: 'accountChanged' })
    )
  })

  it('formatApprovalArgs 抛异常时回退 argsOf，超长自定义值被截断', async () => {
    const throwing = defineTool({
      name: 'fmt_throw',
      group: 'platform',
      risk: 'platform',
      title: '异常摘要回退',
      description: '测试 formatApprovalArgs 异常回退',
      input: { id: z.string() },
      formatApprovalArgs() {
        throw new Error('boom')
      },
      run: async () => ok('ok')
    })
    const huge = defineTool({
      name: 'fmt_huge',
      group: 'platform',
      risk: 'platform',
      title: '超长摘要截断',
      description: '测试 formatApprovalArgs 截断',
      input: {},
      formatApprovalArgs() {
        return [{ key: 'summary', value: 'x'.repeat(5000) }]
      },
      run: async () => ok('ok')
    })
    const approvals = createApprovals({
      changed: () => {},
      focus: () => {},
      timeoutMs: 1000,
      limit: 2
    })
    const host = createToolHost({
      tools: [throwing, huge],
      permission: () => 'ask',
      approvals,
      identity: async () => ({ platformKey: 'a'.repeat(64), name: '甲' }),
      ctx: { call: vi.fn() as never },
      record: vi.fn(),
      logger: silent
    })

    const p1 = host.call(call('fmt_throw', { id: '42' }))
    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(1))
    expect(approvals.pending()[0]?.args).toEqual([{ key: 'id', value: '42' }])
    approvals.answer(approvals.pending()[0]?.id ?? '', true)
    expect(await p1).not.toMatchObject({ isError: true })

    const p2 = host.call(call('fmt_huge', {}))
    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(1))
    expect(approvals.pending()[0]?.args[0]?.value.length).toBe(4001)
    approvals.answer(approvals.pending()[0]?.id ?? '', true)
    expect(await p2).not.toMatchObject({ isError: true })
  })
})
