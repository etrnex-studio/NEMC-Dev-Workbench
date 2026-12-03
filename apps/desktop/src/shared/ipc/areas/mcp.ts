/** mcp 模块的 IPC 契约：服务开关与端口、工具权限、Agent 与 CLI 接入、调用确认；访问令牌只在主进程。 */
import type {
  AgentCliPatch,
  McpAgentView,
  McpApprovalView,
  McpExposureMode,
  McpOverview,
  McpPermission,
  McpToolView,
  McpTransport
} from '../../dto/mcp'

export interface McpContract {
  'mcp:overview': { request: null; response: McpOverview }
  'mcp:set-enabled': { request: { enabled: boolean }; response: McpOverview }
  'mcp:set-unrestricted': { request: { unrestricted: boolean }; response: McpOverview }
  'mcp:set-exposure-mode': { request: { mode: McpExposureMode }; response: McpOverview }
  'mcp:set-port': { request: { port: number }; response: McpOverview }
  /** 换一个新的访问令牌；已写入的 Agent 配置随之失效，需要重新写入。 */
  'mcp:rotate-token': { request: null; response: McpOverview }
  /** 把通用的连接配置（含令牌）复制到剪贴板，令牌不经过渲染进程。 */
  'mcp:copy-config': { request: { transport: McpTransport }; response: null }
  'mcp:tools': { request: null; response: readonly McpToolView[] }
  'mcp:set-permission': {
    request: { tools: readonly string[]; permission: McpPermission }
    response: readonly McpToolView[]
  }
  'mcp:reset-permissions': { request: null; response: readonly McpToolView[] }
  'mcp:agents': { request: null; response: readonly McpAgentView[] }
  'mcp:agent-install': { request: { id: string }; response: readonly McpAgentView[] }
  'mcp:agent-install-and-mark': { request: { id: string }; response: readonly McpAgentView[] }
  'mcp:agent-remove': { request: { id: string }; response: readonly McpAgentView[] }
  'mcp:agent-set-cli': { request: AgentCliPatch; response: readonly McpAgentView[] }
  'mcp:agent-probe-cli': { request: { id: string }; response: readonly McpAgentView[] }
  'mcp:approvals': { request: null; response: readonly McpApprovalView[] }
  'mcp:approval-answer': { request: { id: string; allow: boolean }; response: null }
}

export interface McpEvents {
  /** 服务状态与已连接的 Agent 变化。 */
  'mcp:changed': McpOverview
  /** 等待确认的调用变化（新增、回答或超时）。 */
  'mcp:approvals-changed': readonly McpApprovalView[]
}

export const MCP_CHANNELS = [
  'mcp:overview',
  'mcp:set-enabled',
  'mcp:set-unrestricted',
  'mcp:set-exposure-mode',
  'mcp:set-port',
  'mcp:rotate-token',
  'mcp:copy-config',
  'mcp:tools',
  'mcp:set-permission',
  'mcp:reset-permissions',
  'mcp:agents',
  'mcp:agent-install',
  'mcp:agent-install-and-mark',
  'mcp:agent-remove',
  'mcp:agent-set-cli',
  'mcp:agent-probe-cli',
  'mcp:approvals',
  'mcp:approval-answer'
] as const satisfies readonly (keyof McpContract)[]

export const MCP_EVENT_CHANNELS = [
  'mcp:changed',
  'mcp:approvals-changed'
] as const satisfies readonly (keyof McpEvents)[]
