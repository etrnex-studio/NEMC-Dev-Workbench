import { describe, expect, it } from 'vitest'
import type { McpPermission, McpToolView } from '../../../../../shared/dto/mcp'
import type { PluginDetail, PluginSummary } from '../../../../../shared/dto/plugins'
import {
  BUILTIN_MCP_TOOL_GROUPS,
  FULL_MODE_PLUGIN_WARN_THRESHOLD,
  UNGROUPED_SUBGROUP_ID,
  buildMcpToolGroups,
  buildPluginMcpSections,
  collectPluginToolMeta,
  isPluginOuterExpanded,
  isPluginSubGroupExpanded
} from './mcp-tools-groups'

function makeBuiltinTool(overrides: Partial<McpToolView> & { name: string }): McpToolView {
  return {
    group: 'workbench',
    risk: 'read',
    restricted: false,
    permission: 'allow',
    choices: ['allow', 'ask', 'deny'],
    defaultPermission: 'allow',
    ...overrides
  }
}

function makePluginTool(
  overrides: Partial<McpToolView> & { name: string; pluginId: string }
): McpToolView {
  return {
    group: 'plugins',
    risk: 'read',
    restricted: false,
    permission: 'deny',
    choices: ['allow', 'ask', 'deny'],
    defaultPermission: 'deny',
    pluginName: overrides.pluginId,
    pluginTrustLevel: 'community',
    pluginHasGroups: false,
    pluginTier: 'extended',
    ...overrides
  }
}

describe('buildMcpToolGroups (内置分组)', () => {
  it('只包含 8 个内置分组并排除 plugins', () => {
    const tools: McpToolView[] = [
      makeBuiltinTool({ name: 'workbench_status', group: 'workbench', permission: 'allow' }),
      makeBuiltinTool({ name: 'projects_list', group: 'projects', permission: 'ask' }),
      makePluginTool({ name: 'plugin_alpha_ping', pluginId: 'alpha', permission: 'allow' })
    ]

    const groups = buildMcpToolGroups({
      allTools: tools,
      query: '',
      groupLabel: (g) => g,
      toolTitle: (t) => t.name,
      toolDesc: () => ''
    })

    expect(groups.map((g) => g.group)).toEqual([...BUILTIN_MCP_TOOL_GROUPS])
    expect(groups.every((g) => (g.group as string) !== 'plugins')).toBe(true)
    expect(groups[0]?.counts).toEqual({ total: 1, allow: 1, ask: 0, deny: 0 })
    expect(groups[0]?.value).toBe('allow')
  })

  it('按关键词筛选内置工具并隐藏无匹配分组', () => {
    const tools: McpToolView[] = [
      makeBuiltinTool({ name: 'workbench_status', group: 'workbench' }),
      makeBuiltinTool({ name: 'projects_list', group: 'projects' })
    ]

    const groups = buildMcpToolGroups({
      allTools: tools,
      query: 'projects',
      groupLabel: (g) => g,
      toolTitle: (t) => t.name,
      toolDesc: () => ''
    })

    expect(groups).toHaveLength(1)
    expect(groups[0]?.group).toBe('projects')
    expect(groups[0]?.tools.map((t) => t.name)).toEqual(['projects_list'])
  })

  it('开启 enabledOnly 时过滤已停用工具并隐藏全停用内置分组', () => {
    const tools: McpToolView[] = [
      makeBuiltinTool({ name: 'workbench_status', group: 'workbench', permission: 'allow' }),
      makeBuiltinTool({ name: 'storage_overview', group: 'workbench', permission: 'deny' }),
      makeBuiltinTool({ name: 'projects_list', group: 'projects', permission: 'deny' })
    ]

    const groups = buildMcpToolGroups({
      allTools: tools,
      query: '',
      enabledOnly: true,
      groupLabel: (g) => g,
      toolTitle: (t) => t.name,
      toolDesc: () => ''
    })

    expect(groups).toHaveLength(1)
    expect(groups[0]?.group).toBe('workbench')
    expect(groups[0]?.tools.map((t) => t.name)).toEqual(['workbench_status'])
    expect(groups[0]?.counts).toEqual({ total: 1, allow: 1, ask: 0, deny: 0 })
  })
})

describe('buildPluginMcpSections (插件 MCP 分组与防膨胀)', () => {
  it('0 个插件时返回空结果且不触发全量警告', () => {
    const result = buildPluginMcpSections({
      allTools: [makeBuiltinTool({ name: 'workbench_status' })],
      query: '',
      enabledOnly: false,
      exposureMode: 'full',
      ungroupedLabel: '其他'
    })

    expect(result.plugins).toEqual([])
    expect(result.totalPluginCount).toBe(0)
    expect(result.totalToolCount).toBe(0)
    expect(result.totalEnabledCount).toBe(0)
    expect(result.enabledToolNames).toEqual([])
    expect(result.manyPlugins).toBe(false)
    expect(result.showFullModeWarning).toBe(false)
  })

  it('1 个未声明子分组插件 (Plugin A) 折叠为单行结构无冗余子分组', () => {
    const tools: McpToolView[] = [
      makePluginTool({
        name: 'plugin_alpha_read',
        pluginId: 'alpha',
        pluginName: 'Alpha 工具集',
        pluginTrustLevel: 'official',
        pluginHasGroups: false,
        permission: 'allow',
        title: '读取状态'
      }),
      makePluginTool({
        name: 'plugin_alpha_write',
        pluginId: 'alpha',
        pluginName: 'Alpha 工具集',
        pluginTrustLevel: 'official',
        pluginHasGroups: false,
        permission: 'deny',
        title: '写入配置'
      })
    ]

    const result = buildPluginMcpSections({
      allTools: tools,
      query: '',
      enabledOnly: false,
      exposureMode: 'compact',
      ungroupedLabel: '其他'
    })

    expect(result.totalPluginCount).toBe(1)
    expect(result.totalToolCount).toBe(2)
    expect(result.totalEnabledCount).toBe(1)
    expect(result.enabledToolNames).toEqual(['plugin_alpha_read'])
    expect(result.manyPlugins).toBe(false)

    const plugin = result.plugins[0]
    expect(plugin?.hasExplicitGroups).toBe(false)
    expect(plugin?.subGroups).toEqual([])
    expect(plugin?.directTools.map((t) => t.name)).toEqual([
      'plugin_alpha_read',
      'plugin_alpha_write'
    ])
    expect(plugin?.counts).toEqual({ total: 2, allow: 1, ask: 0, deny: 1 })
    expect(plugin?.value).toBeNull()

    expect(
      isPluginOuterExpanded({
        pluginId: 'alpha',
        hasExplicitGroups: false,
        manyPlugins: result.manyPlugins,
        isSearching: false,
        enabledOnly: false,
        overrides: new Map()
      })
    ).toBe(false)
  })

  it('2 个混合插件 (<= 3)：Plugin B 外层默认展开、子分组按 pluginGroupOrder 排序且未归组工具落入“其他”', () => {
    const tools: McpToolView[] = [
      makePluginTool({
        name: 'plugin_alpha_ping',
        pluginId: 'alpha',
        pluginName: 'Alpha',
        pluginHasGroups: false,
        permission: 'deny'
      }),
      makePluginTool({
        name: 'plugin_beta_render',
        pluginId: 'beta',
        pluginName: 'Beta 影视管线',
        pluginTrustLevel: 'verified',
        pluginHasGroups: true,
        pluginGroupId: 'render',
        pluginGroupTitle: '渲染输出',
        pluginGroupOrder: 1,
        permission: 'ask',
        pluginTier: 'core'
      }),
      makePluginTool({
        name: 'plugin_beta_cam',
        pluginId: 'beta',
        pluginName: 'Beta 影视管线',
        pluginTrustLevel: 'verified',
        pluginHasGroups: true,
        pluginGroupId: 'camera',
        pluginGroupTitle: '镜头编排',
        pluginGroupOrder: 0,
        permission: 'allow'
      }),
      makePluginTool({
        name: 'plugin_beta_misc',
        pluginId: 'beta',
        pluginName: 'Beta 影视管线',
        pluginTrustLevel: 'verified',
        pluginHasGroups: true,
        permission: 'deny'
      })
    ]

    const result = buildPluginMcpSections({
      allTools: tools,
      query: '',
      enabledOnly: false,
      exposureMode: 'compact',
      ungroupedLabel: '其他'
    })

    expect(result.totalPluginCount).toBe(2)
    expect(result.manyPlugins).toBe(false)

    const beta = result.plugins.find((p) => p.pluginId === 'beta')
    expect(beta?.hasExplicitGroups).toBe(true)
    expect(beta?.directTools).toEqual([])
    expect(beta?.subGroups.map((s) => s.id)).toEqual(['camera', 'render', UNGROUPED_SUBGROUP_ID])
    expect(beta?.subGroups[2]?.title).toBe('其他')
    expect(beta?.subGroups[2]?.isFallback).toBe(true)
    expect(beta?.subGroups[0]?.value).toBe('allow')
    expect(beta?.subGroups[1]?.value).toBe('ask')
    expect(beta?.subGroups[2]?.value).toBe('deny')

    expect(
      isPluginOuterExpanded({
        pluginId: 'beta',
        hasExplicitGroups: true,
        manyPlugins: result.manyPlugins,
        isSearching: false,
        enabledOnly: false,
        overrides: new Map()
      })
    ).toBe(true)
    expect(
      isPluginSubGroupExpanded({
        key: 'beta:camera',
        isSearching: false,
        enabledOnly: false,
        overrides: new Map()
      })
    ).toBe(false)
  })

  it('6+ 混合插件 (> 3) 时 Plugin B 外层默认收起，搜索时自动展开', () => {
    const tools: McpToolView[] = Array.from({ length: 6 }, (_, i) =>
      makePluginTool({
        name: `plugin_p${i}_action`,
        pluginId: `p${i}`,
        pluginName: `Plugin ${i}`,
        pluginHasGroups: i % 2 === 1,
        ...(i % 2 === 1
          ? { pluginGroupId: 'core_ops', pluginGroupTitle: '核心操作', pluginGroupOrder: 0 }
          : {}),
        permission: 'deny'
      })
    )

    const result = buildPluginMcpSections({
      allTools: tools,
      query: '',
      enabledOnly: false,
      exposureMode: 'compact',
      ungroupedLabel: '其他'
    })

    expect(result.totalPluginCount).toBe(6)
    expect(result.manyPlugins).toBe(true)

    const overrides = new Map<string, boolean>()
    expect(
      isPluginOuterExpanded({
        pluginId: 'p1',
        hasExplicitGroups: true,
        manyPlugins: result.manyPlugins,
        isSearching: false,
        enabledOnly: false,
        overrides
      })
    ).toBe(false)

    overrides.set('p1', true)
    expect(
      isPluginOuterExpanded({
        pluginId: 'p1',
        hasExplicitGroups: true,
        manyPlugins: result.manyPlugins,
        isSearching: false,
        enabledOnly: false,
        overrides
      })
    ).toBe(true)

    overrides.set('p1', false)
    expect(
      isPluginOuterExpanded({
        pluginId: 'p1',
        hasExplicitGroups: true,
        manyPlugins: result.manyPlugins,
        isSearching: true,
        enabledOnly: false,
        overrides
      })
    ).toBe(true)
    expect(
      isPluginSubGroupExpanded({
        key: 'p1:core_ops',
        isSearching: true,
        enabledOnly: false,
        overrides: new Map([['p1:core_ops', false]])
      })
    ).toBe(true)
  })

  it('enabledOnly 仅保留 allow/ask 工具，同时保留未筛选总数统计并自动展开', () => {
    const tools: McpToolView[] = [
      makePluginTool({ name: 'plugin_a_1', pluginId: 'a', permission: 'deny' }),
      makePluginTool({
        name: 'plugin_b_1',
        pluginId: 'b',
        pluginHasGroups: true,
        pluginGroupId: 'g1',
        pluginGroupTitle: 'G1',
        pluginGroupOrder: 0,
        permission: 'allow'
      }),
      makePluginTool({
        name: 'plugin_b_2',
        pluginId: 'b',
        pluginHasGroups: true,
        pluginGroupId: 'g2',
        pluginGroupTitle: 'G2',
        pluginGroupOrder: 1,
        permission: 'deny'
      })
    ]

    const result = buildPluginMcpSections({
      allTools: tools,
      query: '',
      enabledOnly: true,
      exposureMode: 'compact',
      ungroupedLabel: '其他'
    })

    expect(result.totalPluginCount).toBe(2)
    expect(result.totalToolCount).toBe(3)
    expect(result.totalEnabledCount).toBe(1)
    expect(result.plugins.map((p) => p.pluginId)).toEqual(['b'])
    expect(result.plugins[0]?.subGroups.map((s) => s.id)).toEqual(['g1'])

    expect(
      isPluginOuterExpanded({
        pluginId: 'b',
        hasExplicitGroups: true,
        manyPlugins: true,
        isSearching: false,
        enabledOnly: true,
        overrides: new Map()
      })
    ).toBe(true)
    expect(
      isPluginSubGroupExpanded({
        key: 'b:g1',
        isSearching: false,
        enabledOnly: true,
        overrides: new Map()
      })
    ).toBe(true)
  })

  it('搜索支持按插件名、子分组标题、工具名与说明匹配', () => {
    const tools: McpToolView[] = [
      makePluginTool({
        name: 'plugin_cinema_shot_list',
        pluginId: 'cinema-pro',
        pluginName: '影视镜头编排器',
        pluginHasGroups: true,
        pluginGroupId: 'timeline',
        pluginGroupTitle: '时间轴控制',
        pluginGroupOrder: 0,
        title: '列出镜头',
        description: '读取当前项目镜头列表'
      }),
      makePluginTool({
        name: 'plugin_cinema_export_mp4',
        pluginId: 'cinema-pro',
        pluginName: '影视镜头编排器',
        pluginHasGroups: true,
        pluginGroupId: 'export',
        pluginGroupTitle: '视频导出',
        pluginGroupOrder: 1,
        title: '导出视频',
        description: '渲染并输出 MP4'
      })
    ]

    const byPluginName = buildPluginMcpSections({
      allTools: tools,
      query: '影视镜头',
      enabledOnly: false,
      exposureMode: 'compact',
      ungroupedLabel: '其他'
    })
    expect(byPluginName.plugins[0]?.allVisibleTools).toHaveLength(2)

    const bySubGroup = buildPluginMcpSections({
      allTools: tools,
      query: '视频导出',
      enabledOnly: false,
      exposureMode: 'compact',
      ungroupedLabel: '其他'
    })
    expect(bySubGroup.plugins[0]?.subGroups.map((s) => s.id)).toEqual(['export'])

    const byToolDesc = buildPluginMcpSections({
      allTools: tools,
      query: 'mp4',
      enabledOnly: false,
      exposureMode: 'compact',
      ungroupedLabel: '其他'
    })
    expect(byToolDesc.plugins[0]?.allVisibleTools.map((t) => t.name)).toEqual([
      'plugin_cinema_export_mp4'
    ])
  })

  it('全量模式下已启用插件工具超过 24 个时触发警告，24 个及以下或精简模式不触发', () => {
    const buildWithCount = (enabledCount: number, exposureMode: 'compact' | 'full') => {
      const tools: McpToolView[] = Array.from({ length: enabledCount + 2 }, (_, i) => {
        const perm: McpPermission = i < enabledCount ? (i % 2 === 0 ? 'allow' : 'ask') : 'deny'
        return makePluginTool({
          name: `plugin_bulk_tool_${i}`,
          pluginId: 'bulk',
          permission: perm
        })
      })
      return buildPluginMcpSections({
        allTools: tools,
        query: '',
        enabledOnly: false,
        exposureMode,
        ungroupedLabel: '其他'
      })
    }

    const atLimit = buildWithCount(FULL_MODE_PLUGIN_WARN_THRESHOLD, 'full')
    expect(atLimit.totalEnabledCount).toBe(24)
    expect(atLimit.showFullModeWarning).toBe(false)

    const overLimitFull = buildWithCount(FULL_MODE_PLUGIN_WARN_THRESHOLD + 1, 'full')
    expect(overLimitFull.totalEnabledCount).toBe(25)
    expect(overLimitFull.enabledToolNames).toHaveLength(25)
    expect(overLimitFull.showFullModeWarning).toBe(true)

    const overLimitCompact = buildWithCount(FULL_MODE_PLUGIN_WARN_THRESHOLD + 5, 'compact')
    expect(overLimitCompact.showFullModeWarning).toBe(false)
  })

  it('支持超长中英文插件名、无空格长工具标识与旧版元数据回退', () => {
    const longName =
      '超长中文与English混合命名插件SuperLongUnbrokenIdentifierForStressTestingOverflowLayout'
    const longTool =
      'plugin_very_long_organization_cinema_toolkit_render_pipeline_export_shot_a1b2c3d4'
    const tools: McpToolView[] = [
      {
        name: longTool,
        group: 'plugins',
        risk: 'write',
        restricted: false,
        permission: 'ask',
        choices: ['allow', 'ask', 'deny'],
        defaultPermission: 'deny'
      }
    ]
    const summary = { id: 'long-plugin', name: longName } as PluginSummary
    const detail = {
      id: 'long-plugin',
      name: longName,
      trustLevel: 'local',
      sourceKind: 'dev-dir',
      mcpTools: [
        {
          toolName: longTool,
          rawName: 'export_shot',
          title: '超长无空格标识符导出镜头工具',
          description: '验证窄视口下长标识与长名称的元信息回退',
          risk: 'write',
          permission: 'ask'
        }
      ]
    } as unknown as PluginDetail

    const meta = collectPluginToolMeta([summary], { 'long-plugin': detail })
    const result = buildPluginMcpSections({
      allTools: tools,
      query: 'a1b2c3d4',
      enabledOnly: false,
      exposureMode: 'compact',
      ungroupedLabel: '其他',
      pluginMeta: meta
    })

    expect(result.plugins).toHaveLength(1)
    expect(result.plugins[0]?.pluginName).toBe(longName)
    expect(result.plugins[0]?.sourceKind).toBe('dev-dir')
    expect(result.plugins[0]?.directTools[0]?.name).toBe(longTool)
  })
})
