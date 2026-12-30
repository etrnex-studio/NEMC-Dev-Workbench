/** 会话级 MCP 工具暴露策略：解析 URL query（mode + scope）并计算该会话直出的工具集合与连接 URL。 */
import type { PluginMcpToolTier } from '@workbench/plugin-contract'
import {
  MCP_EXPOSURE_MODES,
  MCP_TOOL_GROUPS,
  type McpExposureMode,
  type McpScopeToken,
  type McpToolGroup
} from '../../../shared/dto/mcp'

const MAX_SCOPES = 8
export const BARE_PLUGINS_DIRECT_CAP = 16
const VALID_MODES = new Set<string>(MCP_EXPOSURE_MODES)
const VALID_GROUPS = new Set<string>(MCP_TOOL_GROUPS)
const PLUGIN_ID_RE = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/
const PLUGIN_GROUP_ID_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/
const PLUGIN_SCOPE_PREFIX = 'plugin:'

/** 精简模式下未指定 scope 时默认直出的高频只读起步工具。 */
const COMPACT_CORE_TOOLS = new Set<string>(['workbench_status', 'projects_list'])

export interface SessionExposure {
  readonly mode: McpExposureMode
  readonly scopes: readonly McpScopeToken[]
}

interface ExposableTool {
  readonly name: string
  readonly group: McpToolGroup
  readonly pluginId?: string
  readonly pluginGroupId?: string
  readonly pluginTier?: PluginMcpToolTier
}

interface ParsedPluginScope {
  readonly pluginId: string
  readonly groupId?: string
}

function parsePluginScopeToken(token: string): ParsedPluginScope | null {
  if (!token.startsWith(PLUGIN_SCOPE_PREFIX)) return null
  const parts = token.slice(PLUGIN_SCOPE_PREFIX.length).split(':')
  const pluginId = parts[0]
  if (!pluginId || !PLUGIN_ID_RE.test(pluginId)) return null
  if (parts.length === 1) return { pluginId }
  const groupId = parts[1]
  if (parts.length === 2 && groupId && PLUGIN_GROUP_ID_RE.test(groupId)) {
    return { pluginId, groupId }
  }
  return null
}

function isValidScopeToken(token: string): token is McpScopeToken {
  return VALID_GROUPS.has(token) || parsePluginScopeToken(token) !== null
}

function parseScopes(raw: string | undefined): readonly McpScopeToken[] {
  if (!raw) return []
  const seen = new Set<McpScopeToken>()
  for (const part of raw.split(',')) {
    const token = part.trim()
    if (!isValidScopeToken(token)) continue
    seen.add(token)
    if (seen.size >= MAX_SCOPES) break
  }
  return [...seen]
}

/** 从 initialize 固化的查询参数与全局默认模式解析当前会话的暴露策略；非法值静默兜底。 */
export function parseSessionExposure(
  query: Readonly<Record<string, string>> | undefined,
  defaultMode: McpExposureMode
): SessionExposure {
  const rawMode = query?.['mode']?.trim()
  const mode: McpExposureMode =
    rawMode && VALID_MODES.has(rawMode) ? (rawMode as McpExposureMode) : defaultMode
  const scopes = parseScopes(query?.['scope'])
  return { mode, scopes }
}

function matchesPluginScope(tool: ExposableTool, token: McpScopeToken): boolean {
  if (tool.group !== 'plugins' || !tool.pluginId) return false
  const parsed = parsePluginScopeToken(token)
  if (!parsed || parsed.pluginId !== tool.pluginId) return false
  return parsed.groupId === undefined || parsed.groupId === tool.pluginGroupId
}

function matchesExplicitScope(tool: ExposableTool, scopes: readonly McpScopeToken[]): boolean {
  for (const token of scopes) {
    if (token === 'plugins') continue
    if (token === tool.group || matchesPluginScope(tool, token)) return true
  }
  return false
}

/** 判断某个业务工具是否应在当前会话的 tools/list 中直接暴露。 */
export function isToolExposedDirectly(tool: ExposableTool, exposure: SessionExposure): boolean {
  if (exposure.mode === 'full') return true
  if (exposure.scopes.length === 0) return COMPACT_CORE_TOOLS.has(tool.name)
  if (matchesExplicitScope(tool, exposure.scopes)) return true
  return tool.group === 'plugins' && exposure.scopes.includes('plugins')
}

function pickBarePluginTools<T extends { readonly tool: ExposableTool }>(
  candidates: readonly T[]
): ReadonlySet<T> {
  if (candidates.length <= BARE_PLUGINS_DIRECT_CAP) return new Set(candidates)
  const core = candidates
    .filter((entry) => entry.tool.pluginTier === 'core')
    .slice(0, BARE_PLUGINS_DIRECT_CAP)
  return new Set(core)
}

/** 按当前会话暴露策略裁剪直出工具，并在裸 scope=plugins 超限时仅直出最多 16 个 core 插件工具。 */
export function selectExposedTools<T extends { readonly tool: ExposableTool }>(
  entries: readonly T[],
  exposure: SessionExposure,
  isEnabled: (tool: T['tool']) => boolean
): readonly T[] {
  const enabled = entries.filter((entry) => isEnabled(entry.tool))
  if (exposure.mode === 'full') return enabled
  if (exposure.scopes.length === 0) {
    return enabled.filter((entry) => COMPACT_CORE_TOOLS.has(entry.tool.name))
  }
  const hasBarePlugins = exposure.scopes.includes('plugins')
  const explicitSet = new Set<T>()
  const barePluginCandidates: T[] = []
  for (const entry of enabled) {
    if (matchesExplicitScope(entry.tool, exposure.scopes)) {
      explicitSet.add(entry)
    } else if (hasBarePlugins && entry.tool.group === 'plugins') {
      barePluginCandidates.push(entry)
    }
  }
  const bareSelected = hasBarePlugins ? pickBarePluginTools(barePluginCandidates) : new Set<T>()
  return enabled.filter((entry) => explicitSet.has(entry) || bareSelected.has(entry))
}

/** 生成带 mode/scope 查询参数的本机 MCP URL（不含任何敏感令牌）。 */
export function buildScopedMcpUrl(
  baseUrl: string,
  opts?: {
    readonly mode?: McpExposureMode
    readonly scopes?: readonly McpScopeToken[]
  }
): string {
  if (!opts || (!opts.mode && (!opts.scopes || opts.scopes.length === 0))) return baseUrl
  const params = new URLSearchParams()
  if (opts.mode) params.set('mode', opts.mode)
  if (opts.scopes && opts.scopes.length > 0) {
    const clean = [...new Set(opts.scopes.filter(isValidScopeToken))].slice(0, MAX_SCOPES)
    if (clean.length > 0) params.set('scope', clean.join(','))
  }
  const qs = params.toString()
  return qs ? `${baseUrl}?${qs}` : baseUrl
}
