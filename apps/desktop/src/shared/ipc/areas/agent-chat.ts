/** agent-chat 模块的 IPC 契约：编辑器内共用 ACP 对话、连接探测、模型/推理深度/权限配置、会话持久化与检查点回滚。 */
import type {
  AgentChatCliOption,
  AgentChatConfigOption,
  AgentChatConnectInput,
  AgentChatConnectResult,
  AgentChatConversationRecord,
  AgentChatConversationSummary,
  AgentChatDomain,
  AgentChatHistoryChangedEvent,
  AgentChatMcpStatus,
  AgentChatPermissionPolicy,
  AgentChatSendInput,
  AgentChatSendResult,
  AgentChatStreamEvent
} from '../../dto/agent-chat'

export interface AgentChatContract {
  'agent-chat:clis': { request: null; response: readonly AgentChatCliOption[] }
  'agent-chat:mcp-status': { request: null; response: AgentChatMcpStatus }
  'agent-chat:mcp-enable': { request: null; response: AgentChatMcpStatus }
  'agent-chat:connect': { request: AgentChatConnectInput; response: AgentChatConnectResult }
  'agent-chat:send': { request: AgentChatSendInput; response: AgentChatSendResult }
  'agent-chat:cancel': { request: { readonly chatId: string }; response: null }
  'agent-chat:reset': { request: { readonly chatId: string }; response: null }
  'agent-chat:set-config': {
    request: { readonly chatId: string; readonly configId: string; readonly value: string }
    response: readonly AgentChatConfigOption[]
  }
  'agent-chat:set-policy': {
    request: { readonly chatId: string; readonly policy: AgentChatPermissionPolicy }
    response: null
  }
  'agent-chat:permission': {
    request: {
      readonly requestId: string
      readonly optionId: string | null
      readonly chatId?: string
    }
    response: null
  }
  'agent-chat:rollback': {
    request: { readonly tabId: string; readonly checkpointId: string }
    response: null
  }
  'agent-chat:history-list': {
    request: {
      readonly projectId: string
      readonly domain?: AgentChatDomain
      readonly chatId?: string
    }
    response: readonly AgentChatConversationSummary[]
  }
  'agent-chat:history-get': {
    request: { readonly conversationId: string }
    response: AgentChatConversationRecord | null
  }
  'agent-chat:history-save': {
    request: AgentChatConversationRecord
    response: AgentChatConversationSummary
  }
  'agent-chat:history-delete': {
    request: { readonly conversationId: string }
    response: null
  }
}

export interface AgentChatEvents {
  'agent-chat:event': AgentChatStreamEvent
  'agent-chat:history-changed': AgentChatHistoryChangedEvent
}

export const AGENT_CHAT_CHANNELS = [
  'agent-chat:clis',
  'agent-chat:mcp-status',
  'agent-chat:mcp-enable',
  'agent-chat:connect',
  'agent-chat:send',
  'agent-chat:cancel',
  'agent-chat:reset',
  'agent-chat:set-config',
  'agent-chat:set-policy',
  'agent-chat:permission',
  'agent-chat:rollback',
  'agent-chat:history-list',
  'agent-chat:history-get',
  'agent-chat:history-save',
  'agent-chat:history-delete'
] as const satisfies readonly (keyof AgentChatContract)[]

export const AGENT_CHAT_EVENT_CHANNELS = [
  'agent-chat:event',
  'agent-chat:history-changed'
] as const satisfies readonly (keyof AgentChatEvents)[]
