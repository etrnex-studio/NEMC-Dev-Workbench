/** 工具权限：默认值按风险给出；向平台写入的工具只能每次确认或停用，不能设为直接执行。 */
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

export const choicesOf = (risk: McpRisk): readonly McpPermission[] =>
  risk === 'platform' ? ['ask', 'deny'] : MCP_PERMISSIONS

/** 保存的值不在可选范围内（例如手改了设置文件）时按默认值处理。 */
export function permissionOf(
  tool: Pick<McpTool, 'name' | 'risk'>,
  saved: Readonly<Record<string, McpPermission>>
): McpPermission {
  const value = saved[tool.name]
  return value && choicesOf(tool.risk).includes(value) ? value : DEFAULTS[tool.risk]
}

export const toolViewOf = (
  tool: McpTool,
  saved: Readonly<Record<string, McpPermission>>
): McpToolView => ({
  name: tool.name,
  group: tool.group,
  risk: tool.risk,
  permission: permissionOf(tool, saved),
  choices: choicesOf(tool.risk),
  defaultPermission: DEFAULTS[tool.risk]
})
