/** agent-chat 模块端口：子进程 ACP 启动器、CLI 解析、MCP 连接信息、项目目录、检查点与历史文件路径由组合根注入。 */
import type { Result } from '@workbench/shared'
import type {
  AgentChatDomain,
  AgentChatMcpStatus,
  AgentChatStreamEvent
} from '../../../shared/dto/agent-chat'
import type { AgentAcpMode, McpAgentView } from '../../../shared/dto/mcp'
import type { AcpSpawner } from '../../infra/acp-process'
import type { Logger } from '../../infra/logger'
import type { Publish } from '../../ipc/events'

interface AgentChatLaunchTarget {
  readonly agentId: string
  readonly name: string
  readonly acpMode: AgentAcpMode
  readonly command: string | null
  readonly args: readonly string[]
  readonly bridgePackage: string | null
}

export interface AgentChatDeps {
  readonly spawnAcp: AcpSpawner
  readonly listAgents: () => Promise<readonly McpAgentView[]>
  readonly resolveLaunch: (agentId: string) => Promise<Result<AgentChatLaunchTarget>>
  readonly mcpConnection: (domain: AgentChatDomain) => Promise<{
    readonly running: boolean
    readonly url: string
    readonly token: string
  }>
  readonly activeMcpToken?: () => string
  readonly mcpStatus: () => AgentChatMcpStatus
  readonly enableMcp: () => Promise<AgentChatMcpStatus>
  readonly projectDirOf: (projectId: string) => Promise<Result<string>>
  readonly createCheckpoint: (tabId: string, label: string) => Promise<string | null>
  readonly restoreCheckpoint: (tabId: string, checkpointId: string) => Promise<Result<unknown>>
  readonly historyFile: string
  readonly publish: Publish
  readonly publishToChat?: (chatId: string, event: AgentChatStreamEvent) => void
  readonly appVersion: string
  readonly logger: Logger
}
