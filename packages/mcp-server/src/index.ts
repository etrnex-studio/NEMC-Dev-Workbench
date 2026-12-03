/** @workbench/mcp-server：MCP 协议层（方法分派、Streamable HTTP 传输与 stdio 桥），工具由使用方提供；职责见包内 README。 */
export { PROTOCOL_VERSIONS, type ProtocolVersion } from './protocol'
export {
  errorResult,
  textResult,
  type ToolAnnotations,
  type ToolContent,
  type ToolDescriptor,
  type ToolResult
} from './tools'
export {
  createMcpServer,
  type McpClient,
  type McpServer,
  type McpSessionState,
  type ToolCall
} from './server'
export type { SessionInfo } from './sessions'
export { createMcpHttp, MCP_PATH, type McpHttp } from './http'
export {
  BRIDGE_FLAG,
  BRIDGE_TOKEN_ENV,
  BRIDGE_URL_FLAG,
  runStdioBridge,
  type StdioBridgeOptions
} from './stdio-bridge'
