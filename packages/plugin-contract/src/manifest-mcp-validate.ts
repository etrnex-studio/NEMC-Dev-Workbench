/** 插件清单 MCP 工具分组、工具配额与编辑器域 mcpScopes 校验器。 */
import {
  PLUGIN_MAX_EDITOR_DOMAIN_MCP_SCOPES,
  PLUGIN_MAX_MCP_CORE_TOOLS,
  PLUGIN_MAX_MCP_TOOLS,
  PLUGIN_MAX_MCP_TOOL_GROUPS,
  PLUGIN_MCP_TOOL_TIERS
} from './manifest'
import { isNonEmptyString, isRecord, PLUGIN_ID_RE, type UnknownRecord } from './validate-helpers'

export interface McpValidationIssue {
  readonly path: string
  readonly message: string
}

const MCP_RISKS = new Set(['read', 'local', 'write'])
const MCP_TIERS: ReadonlySet<string> = new Set(PLUGIN_MCP_TOOL_TIERS)
const MCP_GROUP_ID_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/
const CONTROL_CHAR_RE = /[\r\n\0]/
const MAX_GROUP_TITLE_LEN = 40
const MAX_GROUP_DESC_LEN = 160

function pushIssue(issues: McpValidationIssue[], path: string, message: string): void {
  issues.push({ path, message })
}

interface McpGroupCheckTarget {
  readonly path: string
  readonly declared: Set<string>
  readonly issues: McpValidationIssue[]
}

function validateMcpToolGroupEntry(item: unknown, target: McpGroupCheckTarget): void {
  const { path, declared, issues } = target
  if (!isRecord(item)) {
    pushIssue(issues, path, 'MCP 工具分组必须为对象')
    return
  }
  const id = item['id']
  if (typeof id !== 'string' || !MCP_GROUP_ID_RE.test(id)) {
    pushIssue(
      issues,
      `${path}.id`,
      '分组 id 必须为 1-32 位小写字母、数字、连字符或下划线且以字母数字开头'
    )
  } else if (declared.has(id)) {
    pushIssue(issues, `${path}.id`, `分组 id 重复：${id}`)
  } else {
    declared.add(id)
  }
  const title = item['title']
  if (
    !isNonEmptyString(title) ||
    title.trim().length > MAX_GROUP_TITLE_LEN ||
    CONTROL_CHAR_RE.test(title)
  ) {
    pushIssue(issues, `${path}.title`, `分组标题必须为 1-${MAX_GROUP_TITLE_LEN} 字符且不含控制字符`)
  }
  const desc = item['description']
  if (
    desc !== undefined &&
    (typeof desc !== 'string' || desc.length > MAX_GROUP_DESC_LEN || CONTROL_CHAR_RE.test(desc))
  ) {
    pushIssue(
      issues,
      `${path}.description`,
      `分组描述须为不超过 ${MAX_GROUP_DESC_LEN} 字符的字符串`
    )
  }
}

export function validateMcpToolGroups(
  raw: unknown,
  issues: McpValidationIssue[]
): ReadonlySet<string> {
  const declared = new Set<string>()
  if (raw === undefined) return declared
  if (!Array.isArray(raw)) {
    pushIssue(issues, 'contributes.mcpToolGroups', 'mcpToolGroups 必须为数组')
    return declared
  }
  if (raw.length > PLUGIN_MAX_MCP_TOOL_GROUPS) {
    pushIssue(
      issues,
      'contributes.mcpToolGroups',
      `单个插件最多声明 ${PLUGIN_MAX_MCP_TOOL_GROUPS} 个 MCP 工具分组`
    )
  }
  raw.forEach((item, idx) =>
    validateMcpToolGroupEntry(item, { path: `contributes.mcpToolGroups[${idx}]`, declared, issues })
  )
  return declared
}

interface McpToolCheckContext {
  readonly declaredGroupIds: ReadonlySet<string>
  readonly seenNames: Set<string>
  readonly issues: McpValidationIssue[]
}

function validateMcpToolMetadata(
  tool: UnknownRecord,
  path: string,
  ctx: McpToolCheckContext
): boolean {
  const group = tool['group']
  if (group !== undefined && (typeof group !== 'string' || !ctx.declaredGroupIds.has(group))) {
    pushIssue(ctx.issues, `${path}.group`, '工具 group 必须引用已声明的 mcpToolGroups.id')
  }
  const tier = tool['tier']
  if (tier !== undefined && (typeof tier !== 'string' || !MCP_TIERS.has(tier))) {
    pushIssue(ctx.issues, `${path}.tier`, '工具 tier 仅允许 core 或 extended')
    return false
  }
  return tier === 'core'
}

function validateMcpToolEntry(tool: unknown, path: string, ctx: McpToolCheckContext): boolean {
  if (
    !isRecord(tool) ||
    !isNonEmptyString(tool['name']) ||
    !isNonEmptyString(tool['description'])
  ) {
    pushIssue(ctx.issues, path, 'MCP 工具必须包含 name 与 description')
    return false
  }
  const name = tool['name'].trim()
  if (ctx.seenNames.has(name)) {
    pushIssue(ctx.issues, `${path}.name`, `MCP 工具名称重复：${name}`)
  } else {
    ctx.seenNames.add(name)
  }
  if (typeof tool['risk'] !== 'string' || !MCP_RISKS.has(tool['risk'])) {
    pushIssue(ctx.issues, `${path}.risk`, '插件 MCP 工具风险仅允许 read、local 或 write')
  }
  if (!isRecord(tool['inputSchema']) || tool['inputSchema']['type'] !== 'object') {
    pushIssue(ctx.issues, `${path}.inputSchema`, 'inputSchema 必须为 object 类型 JSON Schema')
  }
  return validateMcpToolMetadata(tool, path, ctx)
}

export function validateMcpTools(
  raw: unknown,
  declaredGroupIds: ReadonlySet<string>,
  issues: McpValidationIssue[]
): void {
  if (raw === undefined) return
  if (!Array.isArray(raw)) {
    pushIssue(issues, 'contributes.mcpTools', 'mcpTools 必须为数组')
    return
  }
  if (raw.length > PLUGIN_MAX_MCP_TOOLS) {
    pushIssue(
      issues,
      'contributes.mcpTools',
      `单个插件最多声明 ${PLUGIN_MAX_MCP_TOOLS} 个 MCP 工具`
    )
  }
  const ctx: McpToolCheckContext = { declaredGroupIds, seenNames: new Set(), issues }
  let coreCount = 0
  raw.forEach((tool, idx) => {
    if (validateMcpToolEntry(tool, `contributes.mcpTools[${idx}]`, ctx)) {
      coreCount += 1
    }
  })
  if (coreCount > PLUGIN_MAX_MCP_CORE_TOOLS) {
    pushIssue(
      issues,
      'contributes.mcpTools',
      `单个插件最多标记 ${PLUGIN_MAX_MCP_CORE_TOOLS} 个 core 级 MCP 工具`
    )
  }
}

function isAllowedDomainMcpScope(
  entry: string,
  pluginId: string,
  declaredGroupIds: ReadonlySet<string>
): boolean {
  const selfScope = `plugin:${pluginId}`
  if (entry === selfScope) return true
  const groupPrefix = `${selfScope}:`
  if (!entry.startsWith(groupPrefix)) return false
  return declaredGroupIds.has(entry.slice(groupPrefix.length))
}

export function validateEditorDomainMcpScopes(input: {
  readonly raw: unknown
  readonly path: string
  readonly pluginId: string | undefined
  readonly declaredGroupIds: ReadonlySet<string>
  readonly issues: McpValidationIssue[]
}): void {
  const { raw, path, pluginId, declaredGroupIds, issues } = input
  if (raw === undefined) return
  if (!Array.isArray(raw)) {
    pushIssue(issues, `${path}.mcpScopes`, 'mcpScopes 必须为字符串数组')
    return
  }
  if (raw.length > PLUGIN_MAX_EDITOR_DOMAIN_MCP_SCOPES) {
    pushIssue(
      issues,
      `${path}.mcpScopes`,
      `单个编辑器域最多声明 ${PLUGIN_MAX_EDITOR_DOMAIN_MCP_SCOPES} 个 mcpScopes`
    )
  }
  const seen = new Set<string>()
  const validPluginId = typeof pluginId === 'string' && PLUGIN_ID_RE.test(pluginId)
  raw.forEach((entry, idx) => {
    const ep = `${path}.mcpScopes[${idx}]`
    if (!isNonEmptyString(entry)) {
      pushIssue(issues, ep, 'mcpScopes 条目必须为非空字符串')
      return
    }
    if (seen.has(entry)) {
      pushIssue(issues, ep, `mcpScopes 条目重复：${entry}`)
      return
    }
    seen.add(entry)
    if (validPluginId && !isAllowedDomainMcpScope(entry, pluginId, declaredGroupIds)) {
      pushIssue(issues, ep, 'mcpScopes 仅允许引用自身插件作用域或已声明子分组')
    }
  })
}
