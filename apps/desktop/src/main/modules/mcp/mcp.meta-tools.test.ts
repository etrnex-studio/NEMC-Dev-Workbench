/** mcp.meta-tools 单元测试：插件目录摘要、按插件/子分组下钻、分页、detail 与 deny 隔离。 */
import { describe, expect, it } from 'vitest'
import { ok } from '@workbench/shared'
import type { McpPermission } from '../../../shared/dto/mcp'
import { runDiscoverTool, type HostedToolEntry } from './mcp.meta-tools'
import { buildPluginMcpTools } from './mcp.plugins'
import type { McpPluginToolDescriptor } from './mcp.ports'
import { defineTool, descriptorOf } from './tools'

function parseTextJson<T>(res: ReturnType<typeof runDiscoverTool>): T {
  const first = res.result.content[0] as { text: string }
  return JSON.parse(first.text) as T
}

function buildEntries(descriptors: readonly McpPluginToolDescriptor[]): readonly HostedToolEntry[] {
  const builtin = defineTool({
    name: 'workbench_status',
    group: 'workbench',
    risk: 'read',
    title: '工作台状态',
    description: '查询工作台运行状态',
    input: {},
    run: async () => ok({ ok: true })
  })
  const pluginTools = buildPluginMcpTools(
    {
      listDynamicTools: () => descriptors,
      callDynamicTool: async () => ok('ok')
    },
    new Set([builtin.name])
  )
  return [builtin, ...pluginTools].map((tool) => ({ tool, descriptor: descriptorOf(tool) }))
}

const SAMPLE_DESCRIPTORS: readonly McpPluginToolDescriptor[] = [
  {
    name: 'plugin_alpha_ping',
    pluginId: 'alpha',
    pluginName: 'Alpha 工具箱',
    pluginHasGroups: false,
    pluginTier: 'core',
    title: 'Ping',
    description: '检测 Alpha 连通性',
    risk: 'read',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'plugin_alpha_secret',
    pluginId: 'alpha',
    pluginName: 'Alpha 工具箱',
    pluginHasGroups: false,
    pluginTier: 'extended',
    title: '未授权工具',
    description: '不应出现在目录或搜索中',
    risk: 'write',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'plugin_beta_cam_start',
    pluginId: 'beta',
    pluginName: 'Beta 导演',
    pluginHasGroups: true,
    pluginGroupId: 'g1',
    pluginGroupTitle: '镜头控制',
    pluginGroupDescription: '管理镜头机位',
    pluginGroupOrder: 0,
    pluginTier: 'core',
    title: '开始拍摄',
    description: '开始录制机位轨迹',
    risk: 'local',
    inputSchema: { type: 'object', properties: { scene: { type: 'string' } } }
  },
  {
    name: 'plugin_beta_cam_stop',
    pluginId: 'beta',
    pluginName: 'Beta 导演',
    pluginHasGroups: true,
    pluginGroupId: 'g1',
    pluginGroupTitle: '镜头控制',
    pluginGroupDescription: '管理镜头机位',
    pluginGroupOrder: 0,
    pluginTier: 'extended',
    title: '停止拍摄',
    description: '停止当前机位录制',
    risk: 'local',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'plugin_beta_export_disabled',
    pluginId: 'beta',
    pluginName: 'Beta 导演',
    pluginHasGroups: true,
    pluginGroupId: 'g2',
    pluginGroupTitle: '导出流程',
    pluginGroupOrder: 1,
    pluginTier: 'extended',
    title: '导出视频',
    description: '停用的分组工具',
    risk: 'write',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'plugin_beta_diag',
    pluginId: 'beta',
    pluginName: 'Beta 导演',
    pluginHasGroups: true,
    pluginTier: 'extended',
    title: '诊断检查',
    description: '未归组的诊断工具',
    risk: 'read',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'plugin_gamma_only_denied',
    pluginId: 'gamma',
    pluginName: 'Gamma 全停用',
    pluginHasGroups: false,
    pluginTier: 'core',
    title: '禁用工具',
    description: '全部停用时插件不出现在目录',
    risk: 'read',
    inputSchema: { type: 'object', properties: {} }
  }
]

const SAMPLE_PERMS: Record<string, McpPermission> = {
  workbench_status: 'allow',
  plugin_alpha_ping: 'allow',
  plugin_alpha_secret: 'deny',
  plugin_beta_cam_start: 'allow',
  plugin_beta_cam_stop: 'ask',
  plugin_beta_export_disabled: 'deny',
  plugin_beta_diag: 'allow',
  plugin_gamma_only_denied: 'deny'
}

describe('workbench_tools_discover', () => {
  it('group=plugins 返回插件目录摘要且绝不泄露 deny 工具或全停用插件', () => {
    const entries = buildEntries(SAMPLE_DESCRIPTORS)
    const res = runDiscoverTool(
      { group: 'plugins' },
      entries,
      (t) => SAMPLE_PERMS[t.name] ?? 'deny'
    )
    expect(res.outcome).toBe('ok')
    const data = parseTextJson<{
      mode: string
      totalAvailable: number
      totalPlugins: number
      nextCursor: number | null
      plugins: Array<{
        pluginId: string
        name: string
        enabledCount: number
        coreCount: number
        groups: Array<{ id: string; title: string; description?: string; count: number }>
      }>
      hint: string
    }>(res)

    expect(data.mode).toBe('plugin_catalog')
    expect(data.totalAvailable).toBe(5)
    expect(data.totalPlugins).toBe(2)
    expect(data.nextCursor).toBeNull()
    expect(data.hint.length).toBeGreaterThan(0)
    expect(data.plugins).toEqual([
      {
        pluginId: 'alpha',
        name: 'Alpha 工具箱',
        enabledCount: 1,
        coreCount: 1,
        groups: []
      },
      {
        pluginId: 'beta',
        name: 'Beta 导演',
        enabledCount: 3,
        coreCount: 1,
        groups: [
          { id: 'g1', title: '镜头控制', description: '管理镜头机位', count: 2 },
          { id: '__other__', title: '其他', count: 1 }
        ]
      }
    ])
  })

  it('支持按 plugin、subGroup、__other__ 下钻并拒绝无 plugin 的 subGroup', () => {
    const entries = buildEntries(SAMPLE_DESCRIPTORS)
    const perm = (t: { readonly name: string }) => SAMPLE_PERMS[t.name] ?? 'deny'

    const invalid = runDiscoverTool({ subGroup: 'g1' }, entries, perm)
    expect(invalid.outcome).toBe('invalid')
    expect(invalid.result.isError).toBe(true)

    const g1 = parseTextJson<{
      totalMatched: number
      nextCursor: number | null
      matched: Array<{ name: string; pluginId?: string; subGroup?: string; tier?: string }>
    }>(runDiscoverTool({ plugin: 'beta', subGroup: 'g1' }, entries, perm))
    expect(g1.totalMatched).toBe(2)
    expect(g1.matched.map((m) => m.name)).toEqual(['plugin_beta_cam_start', 'plugin_beta_cam_stop'])
    expect(g1.matched[0]).toMatchObject({ pluginId: 'beta', subGroup: 'g1', tier: 'core' })
    expect(g1.matched[1]?.tier).toBeUndefined()

    const ungrouped = parseTextJson<{
      totalMatched: number
      matched: Array<{ name: string; subGroup?: string }>
    }>(runDiscoverTool({ plugin: 'beta', subGroup: '__other__' }, entries, perm))
    expect(ungrouped.totalMatched).toBe(1)
    expect(ungrouped.matched[0]?.name).toBe('plugin_beta_diag')
    expect(ungrouped.matched[0]?.subGroup).toBeUndefined()

    // query 可匹配插件名与子分组标题，仍绝不返回 deny 工具
    const byGroupTitle = parseTextJson<{ matched: Array<{ name: string }> }>(
      runDiscoverTool({ query: '镜头控制' }, entries, perm)
    )
    expect(byGroupTitle.matched.map((m) => m.name)).toEqual([
      'plugin_beta_cam_start',
      'plugin_beta_cam_stop'
    ])
  })

  it('支持目录模式与下钻模式的 limit/cursor 确定性分页，并在 detail 返回插件元数据', () => {
    const entries = buildEntries(SAMPLE_DESCRIPTORS)
    const perm = (t: { readonly name: string }) => SAMPLE_PERMS[t.name] ?? 'deny'

    // 目录分页
    const catPage1 = parseTextJson<{
      totalPlugins: number
      nextCursor: number | null
      plugins: Array<{ pluginId: string }>
    }>(runDiscoverTool({ group: 'plugins', limit: 1, cursor: 0 }, entries, perm))
    expect(catPage1.totalPlugins).toBe(2)
    expect(catPage1.plugins.map((p) => p.pluginId)).toEqual(['alpha'])
    expect(catPage1.nextCursor).toBe(1)

    const catPage2 = parseTextJson<{
      nextCursor: number | null
      plugins: Array<{ pluginId: string }>
    }>(runDiscoverTool({ group: 'plugins', limit: 1, cursor: 1 }, entries, perm))
    expect(catPage2.plugins.map((p) => p.pluginId)).toEqual(['beta'])
    expect(catPage2.nextCursor).toBeNull()

    // 下钻分页
    const drillPage1 = parseTextJson<{
      totalMatched: number
      nextCursor: number | null
      matched: Array<{ name: string }>
    }>(runDiscoverTool({ plugin: 'beta', limit: 2, cursor: 0 }, entries, perm))
    expect(drillPage1.totalMatched).toBe(3)
    expect(drillPage1.matched.map((m) => m.name)).toEqual([
      'plugin_beta_cam_start',
      'plugin_beta_cam_stop'
    ])
    expect(drillPage1.nextCursor).toBe(2)

    const drillPage2 = parseTextJson<{
      nextCursor: number | null
      matched: Array<{ name: string }>
    }>(runDiscoverTool({ plugin: 'beta', limit: 2, cursor: 2 }, entries, perm))
    expect(drillPage2.matched.map((m) => m.name)).toEqual(['plugin_beta_diag'])
    expect(drillPage2.nextCursor).toBeNull()

    // detail 返回插件元数据且隐藏 deny
    const detail = parseTextJson<{
      details: Array<{
        name: string
        available: boolean
        pluginId?: string
        pluginGroupId?: string
        pluginGroupTitle?: string
        pluginTier?: string
      }>
    }>(runDiscoverTool({ detail: ['plugin_beta_cam_start', 'plugin_alpha_secret'] }, entries, perm))
    expect(detail.details[0]).toMatchObject({
      name: 'plugin_beta_cam_start',
      available: true,
      pluginId: 'beta',
      pluginGroupId: 'g1',
      pluginGroupTitle: '镜头控制',
      pluginTier: 'core'
    })
    expect(detail.details[1]).toMatchObject({
      name: 'plugin_alpha_secret',
      available: false,
      reason: 'disabled'
    })
  })
})
