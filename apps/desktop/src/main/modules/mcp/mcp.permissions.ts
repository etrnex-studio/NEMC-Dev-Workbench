/** 工具权限：默认值按风险给出；未开启强制解禁权限时，平台写入与受限高风险工具只能询问或停用。 */
import {
  MCP_PERMISSIONS,
  type McpPermission,
  type McpRisk,
  type McpToolView
} from '../../../shared/dto/mcp'
import type { McpTool } from './tools'

const DEFAULTS: Record<McpRisk, McpPermission> = {
  read: 'allow',
  local: 'allow',
  write: 'ask',
  platform: 'ask'
}

export const isRestricted = (tool: Pick<McpTool, 'risk' | 'restricted'>): boolean =>
  tool.risk === 'platform' || tool.restricted === true

export const choicesOf = (
  tool: Pick<McpTool, 'risk' | 'restricted'>,
  unrestricted = false
): readonly McpPermission[] =>
  !unrestricted && isRestricted(tool) ? ['ask', 'deny'] : MCP_PERMISSIONS

/** 保存的值不在可选范围内（例如手改了设置文件或关闭了强制解禁）时按默认值处理。 */
export function permissionOf(
  tool: Pick<McpTool, 'name' | 'risk' | 'restricted'>,
  saved: Readonly<Record<string, McpPermission>>,
  unrestricted = false
): McpPermission {
  const value = saved[tool.name]
  return value && choicesOf(tool, unrestricted).includes(value) ? value : DEFAULTS[tool.risk]
}

export const toolViewOf = (
  tool: McpTool,
  saved: Readonly<Record<string, McpPermission>>,
  unrestricted = false
): McpToolView => ({
  name: tool.name,
  group: tool.group,
  risk: tool.risk,
  restricted: isRestricted(tool),
  permission: permissionOf(tool, saved, unrestricted),
  choices: choicesOf(tool, unrestricted),
  defaultPermission: DEFAULTS[tool.risk]
})
