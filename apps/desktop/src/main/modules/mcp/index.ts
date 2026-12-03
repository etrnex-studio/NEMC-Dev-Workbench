/** mcp 模块：在本机为 Agent 提供工作台的工具（Streamable HTTP），工具权限、调用确认与写入 Agent 配置。 */
import { mcpRoutes } from './mcp.ipc'
import type { McpDeps } from './mcp.ports'
import { createMcpService } from './mcp.service'

export { emptyMcpFile, mcpFileSchema } from './mcp.schema'
export { createCliProber } from './agents'
export { MCP_INSTRUCTIONS, mcpServerInfo } from './mcp.instructions'
export type { McpDeps } from './mcp.ports'
export type { McpService } from './mcp.service'

export function createMcpModule(deps: McpDeps) {
  const service = createMcpService(deps)
  return { service, routes: mcpRoutes(service), start: service.start, stop: service.stop }
}
