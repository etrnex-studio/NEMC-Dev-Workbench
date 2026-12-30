/** 工具与权限分组的纯数据整理：内置分组、插件按插件与子分组聚合、筛选、计数与自适应折叠判定。 */
import type { PluginTrustLevel } from '@workbench/plugin-contract'
import type {
  McpExposureMode,
  McpPermission,
  McpRisk,
  McpToolView
} from '../../../../../shared/dto/mcp'
import type {
  PluginDetail,
  PluginInstallSourceKind,
  PluginSummary
} from '../../../../../shared/dto/plugins'

export const MCP_RISK_TONES: Record<McpRisk, 'default' | 'info' | 'warning' | 'error'> = {
  read: 'default',
  local: 'info',
  write: 'warning',
  platform: 'error'
}

export const BUILTIN_MCP_TOOL_GROUPS = [
  'workbench',
  'projects',
  'studio_ui',
  'studio_anim',
  'testing',
  'platform',
  'data',
  'docs'
] as const

export type BuiltinMcpToolGroup = (typeof BUILTIN_MCP_TOOL_GROUPS)[number]

export const FULL_MODE_PLUGIN_WARN_THRESHOLD = 24
const ADAPTIVE_COLLAPSE_PLUGIN_THRESHOLD = 3
export const UNGROUPED_SUBGROUP_ID = '__other__'

export interface PluginToolMeta {
  readonly pluginId: string
  readonly pluginName: string
  readonly title: string
  readonly description: string
  readonly trustLevel?: PluginTrustLevel
  readonly sourceKind?: PluginInstallSourceKind
}

type McpToolCounts = {
  readonly total: number
  readonly allow: number
  readonly ask: number
  readonly deny: number
}

export interface McpToolGroupItem {
  readonly group: BuiltinMcpToolGroup
  readonly tools: readonly McpToolView[]
  readonly counts: McpToolCounts
  readonly value: McpPermission | null
}

interface PluginMcpSubGroupItem {
  readonly id: string
  readonly title: string
  readonly description?: string
  readonly order: number
  readonly isFallback: boolean
  readonly tools: readonly McpToolView[]
  readonly counts: McpToolCounts
  readonly value: McpPermission | null
}

export interface PluginMcpSectionItem {
  readonly pluginId: string
  readonly pluginName: string
  readonly trustLevel: PluginTrustLevel
  readonly sourceKind?: PluginInstallSourceKind
  readonly hasExplicitGroups: boolean
  readonly counts: McpToolCounts
  readonly value: McpPermission | null
  readonly allVisibleTools: readonly McpToolView[]
  readonly directTools: readonly McpToolView[]
  readonly subGroups: readonly PluginMcpSubGroupItem[]
}

export interface PluginMcpSectionsResult {
  readonly plugins: readonly PluginMcpSectionItem[]
  readonly totalPluginCount: number
  readonly totalToolCount: number
  readonly totalEnabledCount: number
  readonly enabledToolNames: readonly string[]
  readonly manyPlugins: boolean
  readonly showFullModeWarning: boolean
}

export interface BuildPluginMcpSectionsParams {
  readonly allTools: readonly McpToolView[]
  readonly query: string
  readonly enabledOnly: boolean
  readonly exposureMode: McpExposureMode
  readonly ungroupedLabel: string
  readonly pluginMeta?: ReadonlyMap<string, PluginToolMeta>
  readonly toolTitle?: (tool: McpToolView) => string
  readonly toolDesc?: (tool: McpToolView) => string
}

interface PluginBucket {
  readonly pluginId: string
  readonly pluginName: string
  readonly trustLevel: PluginTrustLevel
  readonly sourceKind?: PluginInstallSourceKind
  hasExplicitGroups: boolean
  readonly tools: McpToolView[]
}

function summarizeTools(tools: readonly McpToolView[]): {
  readonly counts: McpToolCounts
  readonly value: McpPermission | null
} {
  let allow = 0
  let ask = 0
  let deny = 0
  for (const tool of tools) {
    if (tool.permission === 'allow') allow += 1
    else if (tool.permission === 'ask') ask += 1
    else deny += 1
  }
  const first = tools[0]?.permission ?? null
  const uniform = tools.length > 0 && tools.every((tool) => tool.permission === first)
  return { counts: { total: tools.length, allow, ask, deny }, value: uniform ? first : null }
}

export function collectPluginToolMeta(
  enabledPlugins: readonly PluginSummary[],
  detailsById: Readonly<Record<string, PluginDetail | undefined>>
): ReadonlyMap<string, PluginToolMeta> {
  const map = new Map<string, PluginToolMeta>()
  for (const summary of enabledPlugins) {
    const detail = detailsById[summary.id]
    if (!detail) continue
    for (const item of detail.mcpTools) {
      map.set(item.toolName, {
        pluginId: detail.id,
        pluginName: detail.name,
        title: item.title,
        description: item.description,
        trustLevel: detail.trustLevel,
        sourceKind: detail.sourceKind
      })
    }
  }
  return map
}

export function buildMcpToolGroups(params: {
  readonly allTools: readonly McpToolView[]
  readonly query: string
  readonly enabledOnly?: boolean
  readonly groupLabel: (group: BuiltinMcpToolGroup) => string
  readonly toolTitle: (tool: McpToolView) => string
  readonly toolDesc: (tool: McpToolView) => string
}): readonly McpToolGroupItem[] {
  const q = params.query.trim().toLowerCase()
  const enabledOnly = params.enabledOnly === true
  const matches = (tool: McpToolView, groupName: string): boolean =>
    [tool.name, params.toolTitle(tool), params.toolDesc(tool), groupName].some((s) =>
      s.toLowerCase().includes(q)
    )
  return BUILTIN_MCP_TOOL_GROUPS.map((group) => {
    const groupName = params.groupLabel(group)
    const inGroup = params.allTools.filter(
      (tool) => tool.group === group && (!enabledOnly || tool.permission !== 'deny')
    )
    const tools = q ? inGroup.filter((tool) => matches(tool, groupName)) : inGroup
    return { group, tools, ...summarizeTools(tools) }
  }).filter((g) => (!q && !enabledOnly) || g.tools.length > 0)
}

function createPluginBucket(tool: McpToolView, fallback?: PluginToolMeta): PluginBucket {
  if (!fallback) {
    const pluginId = tool.pluginId ?? 'unknown'
    return {
      pluginId,
      pluginName: tool.pluginName ?? pluginId,
      trustLevel: tool.pluginTrustLevel ?? 'local',
      sourceKind: tool.pluginSourceKind,
      hasExplicitGroups: false,
      tools: []
    }
  }
  return {
    pluginId: tool.pluginId ?? fallback.pluginId,
    pluginName: tool.pluginName ?? fallback.pluginName,
    trustLevel: tool.pluginTrustLevel ?? fallback.trustLevel ?? 'local',
    sourceKind: tool.pluginSourceKind ?? fallback.sourceKind,
    hasExplicitGroups: false,
    tools: []
  }
}

function bucketPluginTools(
  pluginTools: readonly McpToolView[],
  pluginMeta?: ReadonlyMap<string, PluginToolMeta>
): ReadonlyMap<string, PluginBucket> {
  const buckets = new Map<string, PluginBucket>()
  for (const tool of pluginTools) {
    const fallback = pluginMeta?.get(tool.name)
    const pluginId = tool.pluginId ?? fallback?.pluginId ?? 'unknown'
    let bucket = buckets.get(pluginId)
    if (!bucket) {
      bucket = createPluginBucket(tool, fallback)
      buckets.set(pluginId, bucket)
    }
    if (tool.pluginHasGroups === true || Boolean(tool.pluginGroupId)) {
      bucket.hasExplicitGroups = true
    }
    bucket.tools.push(tool)
  }
  return buckets
}

function buildSubGroups(
  tools: readonly McpToolView[],
  ungroupedLabel: string
): readonly PluginMcpSubGroupItem[] {
  const map = new Map<
    string,
    Omit<PluginMcpSubGroupItem, 'counts' | 'value' | 'tools'> & { readonly tools: McpToolView[] }
  >()
  for (const tool of tools) {
    const isFallback = !tool.pluginGroupId
    const id = tool.pluginGroupId ?? UNGROUPED_SUBGROUP_ID
    let entry = map.get(id)
    if (!entry) {
      entry = {
        id,
        title: isFallback ? ungroupedLabel : (tool.pluginGroupTitle ?? id),
        description: isFallback ? undefined : tool.pluginGroupDescription,
        order: isFallback
          ? Number.MAX_SAFE_INTEGER
          : (tool.pluginGroupOrder ?? Number.MAX_SAFE_INTEGER - 1),
        isFallback,
        tools: []
      }
      map.set(id, entry)
    }
    entry.tools.push(tool)
  }
  return [...map.values()]
    .sort((a, b) =>
      a.isFallback !== b.isFallback
        ? a.isFallback
          ? 1
          : -1
        : a.order - b.order || a.title.localeCompare(b.title)
    )
    .map((entry) => ({ ...entry, ...summarizeTools(entry.tools) }))
}

function buildPluginSection(
  bucket: PluginBucket,
  ctx: {
    readonly q: string
    readonly enabledOnly: boolean
    readonly ungroupedLabel: string
    readonly resolveTitle: (tool: McpToolView) => string
    readonly resolveDesc: (tool: McpToolView) => string
  }
): PluginMcpSectionItem | null {
  const baseTools = ctx.enabledOnly
    ? bucket.tools.filter((tool) => tool.permission !== 'deny')
    : bucket.tools
  if (baseTools.length === 0) return null

  const pluginMatches =
    ctx.q.length > 0 &&
    (bucket.pluginName.toLowerCase().includes(ctx.q) ||
      bucket.pluginId.toLowerCase().includes(ctx.q))
  const visibleTools =
    ctx.q.length === 0 || pluginMatches
      ? baseTools
      : baseTools.filter((tool) => {
          const subTitle =
            tool.pluginGroupTitle ??
            tool.pluginGroupId ??
            (bucket.hasExplicitGroups ? ctx.ungroupedLabel : '')
          return [
            tool.name,
            ctx.resolveTitle(tool),
            ctx.resolveDesc(tool),
            tool.pluginGroupId ?? '',
            subTitle,
            tool.pluginGroupDescription ?? ''
          ].some((field) => field.toLowerCase().includes(ctx.q))
        })

  if (visibleTools.length === 0) return null
  return {
    pluginId: bucket.pluginId,
    pluginName: bucket.pluginName,
    trustLevel: bucket.trustLevel,
    sourceKind: bucket.sourceKind,
    hasExplicitGroups: bucket.hasExplicitGroups,
    ...summarizeTools(visibleTools),
    allVisibleTools: visibleTools,
    directTools: bucket.hasExplicitGroups ? [] : visibleTools,
    subGroups: bucket.hasExplicitGroups ? buildSubGroups(visibleTools, ctx.ungroupedLabel) : []
  }
}

export function buildPluginMcpSections(
  params: BuildPluginMcpSectionsParams
): PluginMcpSectionsResult {
  const pluginTools = params.allTools.filter((tool) => tool.group === 'plugins')
  const enabledToolNames = pluginTools
    .filter((tool) => tool.permission !== 'deny')
    .map((tool) => tool.name)
  const buckets = bucketPluginTools(pluginTools, params.pluginMeta)
  const q = params.query.trim().toLowerCase()
  const resolveTitle =
    params.toolTitle ??
    ((tool: McpToolView) => tool.title ?? params.pluginMeta?.get(tool.name)?.title ?? tool.name)
  const resolveDesc =
    params.toolDesc ??
    ((tool: McpToolView) =>
      tool.description ?? params.pluginMeta?.get(tool.name)?.description ?? '')

  const plugins = [...buckets.values()]
    .map((bucket) =>
      buildPluginSection(bucket, {
        q,
        enabledOnly: params.enabledOnly,
        ungroupedLabel: params.ungroupedLabel,
        resolveTitle,
        resolveDesc
      })
    )
    .filter((item): item is PluginMcpSectionItem => item !== null)
    .sort(
      (a, b) => a.pluginName.localeCompare(b.pluginName) || a.pluginId.localeCompare(b.pluginId)
    )

  const totalPluginCount = buckets.size
  const totalEnabledCount = enabledToolNames.length
  return {
    plugins,
    totalPluginCount,
    totalToolCount: pluginTools.length,
    totalEnabledCount,
    enabledToolNames,
    manyPlugins: totalPluginCount > ADAPTIVE_COLLAPSE_PLUGIN_THRESHOLD,
    showFullModeWarning:
      params.exposureMode === 'full' && totalEnabledCount > FULL_MODE_PLUGIN_WARN_THRESHOLD
  }
}

/** 计算插件外层卡片的展开状态：搜索时始终展开，有手动切换记录时优先，否则 <= 3 个插件时仅显式分组插件默认展开。 */
export function isPluginOuterExpanded(params: {
  readonly pluginId: string
  readonly hasExplicitGroups: boolean
  readonly manyPlugins: boolean
  readonly isSearching: boolean
  readonly enabledOnly: boolean
  readonly overrides: ReadonlyMap<string, boolean>
}): boolean {
  if (params.isSearching) return true
  const override = params.overrides.get(params.pluginId)
  if (override !== undefined) return override
  if (params.enabledOnly) return true
  return params.hasExplicitGroups && !params.manyPlugins
}

/** 计算插件子分组的展开状态：搜索时始终展开，有手动切换记录时优先，仅看已启用时默认展开。 */
export function isPluginSubGroupExpanded(params: {
  readonly key: string
  readonly isSearching: boolean
  readonly enabledOnly: boolean
  readonly overrides: ReadonlyMap<string, boolean>
}): boolean {
  if (params.isSearching) return true
  const override = params.overrides.get(params.key)
  if (override !== undefined) return override
  return params.enabledOnly
}
