/** agent-chat 模块：基于官方 @agentclientprotocol/sdk 的编辑器内共用 ACP 对话运行时。 */
import { agentChatRoutes } from './agent-chat.ipc'
import type { AgentChatDeps } from './agent-chat.ports'
import { createAgentChatService } from './agent-chat.service'

export type { AgentChatDeps } from './agent-chat.ports'

export function createAgentChatModule(deps: AgentChatDeps) {
  const service = createAgentChatService(deps)
  return { service, routes: agentChatRoutes(service), dispose: service.dispose }
}
