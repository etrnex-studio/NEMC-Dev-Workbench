/** 精简模式双全局元工具：workbench_tools_discover（目录摘要、按插件下钻与查 Schema）与 workbench_tool_invoke（复用统一权限/审批管线代理调用）。 */
import { z } from 'zod'
import {
  errorResult,
  textResult,
  type ToolDescriptor,
  type ToolResult
} from '@workbench/mcp-server'
import { MCP_TOOL_GROUPS, type McpPermission, type McpToolGroup } from '../../../shared/dto/mcp'
import { describeIssues, type McpTool } from './tools'

export const DISCOVER_TOOL_NAME = 'workbench_tools_discover'
export const INVOKE_TOOL_NAME = 'workbench_tool_invoke'
const META_TOOL_NAMES = new Set<string>([DISCOVER_TOOL_NAME, INVOKE_TOOL_NAME])
const DEFAULT_DISCOVER_LIMIT = 25
const MAX_DISCOVER_LIMIT = 50
const UNGROUPED_SUBGROUP_ID = '__other__'
const UNGROUPED_SUBGROUP_TITLE = '其他'

const discoverSchema = z
  .object({
    group: z
      .enum(MCP_TOOL_GROUPS)
      .optional()
      .describe(`按分组过滤：${MCP_TOOL_GROUPS.join(' / ')}`),
    plugin: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .optional()
      .describe('按插件 ID 下钻检索该插件已启用的 MCP 工具'),
    subGroup: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .optional()
      .describe('按插件子分组 ID 过滤（须同时提供 plugin；未归组工具传 __other__）'),
    query: z
      .string()
      .trim()
      .max(80)
      .optional()
      .describe('按工具名、标题、简介、插件名或子分组名模糊检索（最多 80 字符）'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_DISCOVER_LIMIT)
      .optional()
      .describe('单次返回条数上限（1~50，默认 25）'),
    cursor: z.number().int().min(0).optional().describe('分页偏移量（非负整数，默认 0）'),
    detail: z
      .array(z.string().trim().min(1).max(64))
      .min(1)
      .max(5)
      .optional()
      .describe('传入 1~5 个具体工具名，返回其完整 inputSchema、风险与权限状态')
  })
  .strict()

type DiscoverInput = z.infer<typeof discoverSchema>

const invokeSchema = z
  .object({
    tool: z.string().trim().min(1).max(64).describe('要调用的真实业务工具名（由 discover 查得）'),
    arguments: z.looseObject({}).optional().describe('传给目标工具的参数对象（可选，默认 {}）')
  })
  .strict()

function toJsonSchema(schema: z.ZodObject): Record<string, unknown> {
  const { $schema: _draft, ...rest } = z.toJSONSchema(schema, {
    target: 'draft-7',
    io: 'input'
  }) as Record<string, unknown>
  return rest
}

export const META_TOOL_DESCRIPTORS: readonly ToolDescriptor[] = [
  {
    name: DISCOVER_TOOL_NAME,
    title: '检索工作台全部可用 MCP 工具',
    description:
      '按分组、插件、子分组或关键词分页检索当前未停用的工作台工具；group="plugins" 返回按插件聚合的目录摘要，传 plugin/subGroup 下钻查看工具，传 detail=["tool_name"] 获取完整 Schema 后经 workbench_tool_invoke 调用。',
    inputSchema: toJsonSchema(discoverSchema),
    annotations: { readOnlyHint: true }
  },
  {
    name: INVOKE_TOOL_NAME,
    title: '代理调用工作台 MCP 工具',
    description:
      '按真实工具名调用任意通过 workbench_tools_discover 查到的业务工具。严格走工作台原有权限、参数校验、确认弹窗与调用审计链路，不可递归调用元工具本身。',
    inputSchema: toJsonSchema(invokeSchema),
    annotations: { readOnlyHint: false }
  }
]

export interface HostedToolEntry {
  readonly tool: McpTool
  readonly descriptor: ToolDescriptor
}

interface EnabledEntry {
  readonly entry: HostedToolEntry
  readonly perm: McpPermission
}

interface PluginCatalogGroupItem {
  readonly id: string
  readonly title: string
  readonly description?: string
  readonly count: number
}

interface PluginCatalogAccumulator {
  readonly pluginId: string
  readonly name: string
  hasGroups: boolean
  enabledCount: number
  coreCount: number
  ungroupedCount: number
  readonly subGroups: Map<
    string,
    { title: string; description?: string; order: number; count: number }
  >
}

function summarize(text: string): string {
  const first = text.split(/[。！？\n]/)[0]?.trim() || text.trim()
  return first.length > 100 ? `${first.slice(0, 99)}…` : first
}

function buildDetailResult(
  names: readonly string[],
  byName: ReadonlyMap<string, HostedToolEntry>,
  permission: (tool: McpTool) => McpPermission
): ToolResult {
  const details = names.map((name) => {
    const entry = byName.get(name)
    if (!entry) return { name, available: false, reason: 'not_found' }
    const perm = permission(entry.tool)
    if (perm === 'deny') return { name, available: false, reason: 'disabled' }
    return {
      name: entry.tool.name,
      available: true,
      group: entry.tool.group,
      risk: entry.tool.risk,
      permission: perm,
      title: entry.tool.title,
      description: entry.tool.description,
      ...(entry.tool.pluginId ? { pluginId: entry.tool.pluginId } : {}),
      ...(entry.tool.pluginGroupId ? { pluginGroupId: entry.tool.pluginGroupId } : {}),
      ...(entry.tool.pluginGroupTitle ? { pluginGroupTitle: entry.tool.pluginGroupTitle } : {}),
      ...(entry.tool.pluginTier ? { pluginTier: entry.tool.pluginTier } : {}),
      inputSchema: entry.descriptor.inputSchema
    }
  })
  return textResult(JSON.stringify({ details }, null, 2))
}

function collectEnabled(
  entries: readonly HostedToolEntry[],
  permission: (tool: McpTool) => McpPermission
): {
  readonly enabled: readonly EnabledEntry[]
  readonly groups: Partial<Record<McpToolGroup, number>>
} {
  const groups: Partial<Record<McpToolGroup, number>> = {}
  const enabled: EnabledEntry[] = []
  for (const entry of entries) {
    const perm = permission(entry.tool)
    if (perm === 'deny') continue
    enabled.push({ entry, perm })
    groups[entry.tool.group] = (groups[entry.tool.group] ?? 0) + 1
  }
  return { enabled, groups }
}

function recordCatalogTool(acc: PluginCatalogAccumulator, tool: McpTool): void {
  acc.enabledCount += 1
  if (tool.pluginTier === 'core') acc.coreCount += 1
  if (tool.pluginHasGroups) acc.hasGroups = true
  if (!tool.pluginGroupId) {
    acc.ungroupedCount += 1
    return
  }
  const existing = acc.subGroups.get(tool.pluginGroupId)
  if (existing) {
    existing.count += 1
    return
  }
  acc.subGroups.set(tool.pluginGroupId, {
    title: tool.pluginGroupTitle ?? tool.pluginGroupId,
    ...(tool.pluginGroupDescription ? { description: tool.pluginGroupDescription } : {}),
    order: tool.pluginGroupOrder ?? Number.MAX_SAFE_INTEGER,
    count: 1
  })
}

function finalizeCatalogGroups(acc: PluginCatalogAccumulator): readonly PluginCatalogGroupItem[] {
  if (!acc.hasGroups) return []
  const ordered = [...acc.subGroups.entries()]
    .sort(([idA, a], [idB, b]) => a.order - b.order || idA.localeCompare(idB))
    .map(([id, info]): PluginCatalogGroupItem => ({
      id,
      title: info.title,
      ...(info.description ? { description: info.description } : {}),
      count: info.count
    }))
  if (acc.ungroupedCount > 0) {
    ordered.push({
      id: UNGROUPED_SUBGROUP_ID,
      title: UNGROUPED_SUBGROUP_TITLE,
      count: acc.ungroupedCount
    })
  }
  return ordered
}

function buildPluginCatalogResult(input: {
  readonly enabled: readonly EnabledEntry[]
  readonly groups: Partial<Record<McpToolGroup, number>>
  readonly cursor: number
  readonly limit: number
}): ToolResult {
  const byPlugin = new Map<string, PluginCatalogAccumulator>()
  for (const { entry } of input.enabled) {
    const { tool } = entry
    if (tool.group !== 'plugins' || !tool.pluginId) continue
    let acc = byPlugin.get(tool.pluginId)
    if (!acc) {
      acc = {
        pluginId: tool.pluginId,
        name: tool.pluginName ?? tool.pluginId,
        hasGroups: Boolean(tool.pluginHasGroups),
        enabledCount: 0,
        coreCount: 0,
        ungroupedCount: 0,
        subGroups: new Map()
      }
      byPlugin.set(tool.pluginId, acc)
    }
    recordCatalogTool(acc, tool)
  }
  const allPlugins = [...byPlugin.values()].map((acc) => ({
    pluginId: acc.pluginId,
    name: acc.name,
    enabledCount: acc.enabledCount,
    coreCount: acc.coreCount,
    groups: finalizeCatalogGroups(acc)
  }))
  const page = allPlugins.slice(input.cursor, input.cursor + input.limit)
  const nextCursor =
    input.cursor + page.length < allPlugins.length ? input.cursor + page.length : null
  return textResult(
    JSON.stringify(
      {
        mode: 'plugin_catalog',
        totalAvailable: input.enabled.length,
        groups: input.groups,
        totalPlugins: allPlugins.length,
        nextCursor,
        plugins: page,
        hint: '传入 plugin（及可选 subGroup）下钻查看工具列表，或传 query 按关键词检索；查看完整参数请传 detail。'
      },
      null,
      2
    )
  )
}

function matchesQuery(tool: McpTool, q: string): boolean {
  if (!q) return true
  const fields = [
    tool.name,
    tool.title,
    tool.description,
    tool.pluginId,
    tool.pluginName,
    tool.pluginGroupTitle
  ]
  return fields.some((field) => field?.toLowerCase().includes(q))
}

function matchesDrilldown(tool: McpTool, input: DiscoverInput, q: string): boolean {
  if (input.group && tool.group !== input.group) return false
  if (input.plugin && (tool.group !== 'plugins' || tool.pluginId !== input.plugin)) return false
  if (input.subGroup) {
    const matchSub =
      input.subGroup === UNGROUPED_SUBGROUP_ID
        ? !tool.pluginGroupId
        : tool.pluginGroupId === input.subGroup
    if (!matchSub) return false
  }
  return matchesQuery(tool, q)
}

function buildDrilldownResult(input: {
  readonly enabled: readonly EnabledEntry[]
  readonly groups: Partial<Record<McpToolGroup, number>>
  readonly args: DiscoverInput
  readonly query: string
  readonly cursor: number
  readonly limit: number
}): ToolResult {
  const filtered = input.enabled.filter(({ entry }) =>
    matchesDrilldown(entry.tool, input.args, input.query)
  )
  const page = filtered.slice(input.cursor, input.cursor + input.limit)
  const nextCursor =
    input.cursor + page.length < filtered.length ? input.cursor + page.length : null
  const matched = page.map(({ entry, perm }) => ({
    name: entry.tool.name,
    group: entry.tool.group,
    risk: entry.tool.risk,
    permission: perm,
    title: entry.tool.title,
    summary: summarize(entry.tool.description),
    ...(entry.tool.pluginId ? { pluginId: entry.tool.pluginId } : {}),
    ...(entry.tool.pluginGroupId ? { subGroup: entry.tool.pluginGroupId } : {}),
    ...(entry.tool.pluginTier === 'core' ? { tier: 'core' as const } : {})
  }))
  return textResult(
    JSON.stringify(
      {
        totalAvailable: input.enabled.length,
        groups: input.groups,
        totalMatched: filtered.length,
        nextCursor,
        matched
      },
      null,
      2
    )
  )
}

function isPluginCatalogQuery(args: DiscoverInput, query: string): boolean {
  return args.group === 'plugins' && !args.plugin && !query
}

/** 执行 workbench_tools_discover：支持插件目录摘要、按插件/子分组下钻分页与按名取完整 Schema。 */
export function runDiscoverTool(
  rawArgs: unknown,
  entries: readonly HostedToolEntry[],
  permission: (tool: McpTool) => McpPermission
): { readonly outcome: 'ok' | 'invalid'; readonly result: ToolResult } {
  const parsed = discoverSchema.safeParse(rawArgs ?? {})
  if (!parsed.success) {
    return { outcome: 'invalid', result: errorResult(describeIssues(parsed.error)) }
  }
  const args = parsed.data
  if (args.subGroup && !args.plugin) {
    return {
      outcome: 'invalid',
      result: errorResult('参数不符合要求：\n- subGroup：指定 subGroup 时必须同时提供 plugin')
    }
  }
  if (args.detail) {
    const byName = new Map(entries.map((e) => [e.tool.name, e]))
    return { outcome: 'ok', result: buildDetailResult(args.detail, byName, permission) }
  }
  const { enabled, groups } = collectEnabled(entries, permission)
  const query = args.query?.toLowerCase() ?? ''
  const limit = args.limit ?? DEFAULT_DISCOVER_LIMIT
  const cursor = args.cursor ?? 0
  if (isPluginCatalogQuery(args, query)) {
    return {
      outcome: 'ok',
      result: buildPluginCatalogResult({ enabled, groups, cursor, limit })
    }
  }
  return {
    outcome: 'ok',
    result: buildDrilldownResult({ enabled, groups, args, query, cursor, limit })
  }
}

/** 校验 workbench_tool_invoke 入参并禁止递归套娃。 */
export function parseInvokeToolArgs(
  rawArgs: unknown
):
  | { readonly ok: true; readonly tool: string; readonly args: Record<string, unknown> }
  | { readonly ok: false; readonly message: string } {
  const parsed = invokeSchema.safeParse(rawArgs ?? {})
  if (!parsed.success) return { ok: false, message: describeIssues(parsed.error) }
  if (META_TOOL_NAMES.has(parsed.data.tool)) {
    return { ok: false, message: `禁止通过 ${INVOKE_TOOL_NAME} 递归调用元工具本身` }
  }
  return { ok: true, tool: parsed.data.tool, args: parsed.data.arguments ?? {} }
}
