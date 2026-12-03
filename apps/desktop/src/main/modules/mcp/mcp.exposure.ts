/** 会话级 MCP 工具暴露策略：解析 URL query（mode + scope）并计算该会话直出的工具集合与连接 URL。 */
import {
  MCP_EXPOSURE_MODES,
  MCP_TOOL_GROUPS,
  type McpExposureMode,
  type McpToolGroup
} from '../../../shared/dto/mcp'

const MAX_SCOPES = 8
const VALID_MODES = new Set<string>(MCP_EXPOSURE_MODES)
const VALID_GROUPS = new Set<string>(MCP_TOOL_GROUPS)

/** 精简模式下未指定 scope 时默认直出的高频只读起步工具。 */
const COMPACT_CORE_TOOLS = new Set<string>(['workbench_status', 'projects_list'])

export interface SessionExposure {
  readonly mode: McpExposureMode
  readonly scopes: readonly McpToolGroup[]
}

function parseScopes(raw: string | undefined): readonly McpToolGroup[] {
  if (!raw) return []
  const seen = new Set<McpToolGroup>()
  for (const part of raw.split(',')) {
    const token = part.trim()
    if (!VALID_GROUPS.has(token)) continue
    seen.add(token as McpToolGroup)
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

/** 判断某个业务工具是否应在当前会话的 tools/list 中直接暴露。 */
export function isToolExposedDirectly(
  tool: { readonly name: string; readonly group: McpToolGroup },
  exposure: SessionExposure
): boolean {
  if (exposure.mode === 'full') return true
  if (exposure.scopes.length > 0) return exposure.scopes.includes(tool.group)
  return COMPACT_CORE_TOOLS.has(tool.name)
}

/** 生成带 mode/scope 查询参数的本机 MCP URL（不含任何敏感令牌）。 */
export function buildScopedMcpUrl(
  baseUrl: string,
  opts?: {
    readonly mode?: McpExposureMode
    readonly scopes?: readonly McpToolGroup[]
  }
): string {
  if (!opts || (!opts.mode && (!opts.scopes || opts.scopes.length === 0))) return baseUrl
  const params = new URLSearchParams()
  if (opts.mode) params.set('mode', opts.mode)
  if (opts.scopes && opts.scopes.length > 0) {
    const clean = opts.scopes.filter((g) => VALID_GROUPS.has(g)).slice(0, MAX_SCOPES)
    if (clean.length > 0) params.set('scope', clean.join(','))
  }
  const qs = params.toString()
  return qs ? `${baseUrl}?${qs}` : baseUrl
}
