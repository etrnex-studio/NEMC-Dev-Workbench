/** 编辑器共用 Agent 对话 IPC 封装（含配置切换、权限策略、历史持久化、跨窗广播与外链打开）。 */
import type {
  AgentChatConnectInput,
  AgentChatConversationRecord,
  AgentChatDomain,
  AgentChatHistoryChangedEvent,
  AgentChatPermissionPolicy,
  AgentChatSendInput,
  AgentChatStreamEvent
} from '../../../../../../shared/dto/agent-chat'
import { subscribe } from '../../../../ipc/client'
import { invoke } from '../../../../ipc/invoke'

export const agentChatApi = {
  listClis: () => invoke('agent-chat:clis', null),
  mcpStatus: () => invoke('agent-chat:mcp-status', null),
  enableMcp: () => invoke('agent-chat:mcp-enable', null),
  connect: (input: AgentChatConnectInput) => invoke('agent-chat:connect', input),
  send: (input: AgentChatSendInput) => invoke('agent-chat:send', input),
  cancel: (chatId: string) => invoke('agent-chat:cancel', { chatId }),
  reset: (chatId: string) => invoke('agent-chat:reset', { chatId }),
  setConfig: (chatId: string, configId: string, value: string) =>
    invoke('agent-chat:set-config', { chatId, configId, value }),
  setPolicy: (chatId: string, policy: AgentChatPermissionPolicy) =>
    invoke('agent-chat:set-policy', { chatId, policy }),
  answerPermission: (requestId: string, optionId: string | null, chatId?: string) =>
    invoke('agent-chat:permission', {
      requestId,
      optionId,
      ...(chatId ? { chatId } : {})
    }),
  rollback: (tabId: string, checkpointId: string) =>
    invoke('agent-chat:rollback', { tabId, checkpointId }),
  historyList: (
    projectId: string,
    opts?: { readonly domain?: AgentChatDomain; readonly chatId?: string }
  ) =>
    invoke('agent-chat:history-list', {
      projectId,
      ...(opts?.domain ? { domain: opts.domain } : {}),
      ...(opts?.chatId ? { chatId: opts.chatId } : {})
    }),
  historyGet: (conversationId: string) => invoke('agent-chat:history-get', { conversationId }),
  historySave: (record: AgentChatConversationRecord) => invoke('agent-chat:history-save', record),
  historyDelete: (conversationId: string) =>
    invoke('agent-chat:history-delete', { conversationId }),
  openExternal: (url: string) => invoke('app:open-external', { url }),
  onEvent: (listener: (event: AgentChatStreamEvent) => void) =>
    subscribe('agent-chat:event', listener),
  onHistoryChanged: (listener: (event: AgentChatHistoryChangedEvent) => void) =>
    subscribe('agent-chat:history-changed', listener)
}
