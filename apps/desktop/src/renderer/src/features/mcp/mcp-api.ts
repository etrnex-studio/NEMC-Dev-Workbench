import type {
  AgentCliPatch,
  McpExposureMode,
  McpPermission,
  McpTransport
} from '../../../../shared/dto/mcp'
import { invoke } from '../../ipc/invoke'

/** Agent 工具设置的 IPC 调用；访问令牌不经过这里（复制配置由主进程直接写剪贴板）。 */
export const mcpApi = {
  overview: () => invoke('mcp:overview', null),
  setEnabled: (enabled: boolean) => invoke('mcp:set-enabled', { enabled }),
  setUnrestricted: (unrestricted: boolean) => invoke('mcp:set-unrestricted', { unrestricted }),
  setExposureMode: (mode: McpExposureMode) => invoke('mcp:set-exposure-mode', { mode }),
  setPort: (port: number) => invoke('mcp:set-port', { port }),
  rotateToken: () => invoke('mcp:rotate-token', null),
  copyConfig: (transport: McpTransport) => invoke('mcp:copy-config', { transport }),
  tools: () => invoke('mcp:tools', null),
  setPermission: (tools: readonly string[], permission: McpPermission) =>
    invoke('mcp:set-permission', { tools, permission }),
  resetPermissions: () => invoke('mcp:reset-permissions', null),
  agents: () => invoke('mcp:agents', null),
  install: (id: string) => invoke('mcp:agent-install', { id }),
  installAndMark: (id: string) => invoke('mcp:agent-install-and-mark', { id }),
  remove: (id: string) => invoke('mcp:agent-remove', { id }),
  setCli: (patch: AgentCliPatch) => invoke('mcp:agent-set-cli', patch),
  probeCli: (id: string) => invoke('mcp:agent-probe-cli', { id })
}
