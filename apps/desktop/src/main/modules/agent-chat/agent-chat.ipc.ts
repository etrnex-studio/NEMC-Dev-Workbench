/** agent-chat IPC 路由注册。 */
import { ok } from '@workbench/shared'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import {
  chatIdSchema,
  connectSchema,
  conversationIdSchema,
  historyListSchema,
  historySaveSchema,
  listClisSchema,
  permissionAnswerSchema,
  rollbackSchema,
  sendPromptSchema,
  setConfigSchema,
  setPolicySchema
} from './agent-chat.schema'
import type { AgentChatService } from './agent-chat.service'

function sessionRoutes(service: AgentChatService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'agent-chat:clis',
      schema: listClisSchema,
      handle: async () => ok(await service.listClis())
    }),
    defineRoute({
      channel: 'agent-chat:mcp-status',
      schema: listClisSchema,
      handle: () => ok(service.mcpStatus())
    }),
    defineRoute({
      channel: 'agent-chat:mcp-enable',
      schema: listClisSchema,
      handle: async () => ok(await service.enableMcp())
    }),
    defineRoute({
      channel: 'agent-chat:connect',
      schema: connectSchema,
      handle: (input) => service.connect(input)
    }),
    defineRoute({
      channel: 'agent-chat:send',
      schema: sendPromptSchema,
      handle: (input) => service.send(input)
    }),
    defineRoute({
      channel: 'agent-chat:cancel',
      schema: chatIdSchema,
      handle: ({ chatId }) => service.cancel(chatId)
    }),
    defineRoute({
      channel: 'agent-chat:reset',
      schema: chatIdSchema,
      handle: ({ chatId }) => service.reset(chatId)
    }),
    defineRoute({
      channel: 'agent-chat:set-config',
      schema: setConfigSchema,
      handle: ({ chatId, configId, value }) => service.setConfig(chatId, configId, value)
    }),
    defineRoute({
      channel: 'agent-chat:set-policy',
      schema: setPolicySchema,
      handle: ({ chatId, policy }) => service.setPolicy(chatId, policy)
    }),
    defineRoute({
      channel: 'agent-chat:permission',
      schema: permissionAnswerSchema,
      handle: ({ requestId, optionId, chatId }) =>
        service.answerPermission(requestId, optionId, chatId)
    }),
    defineRoute({
      channel: 'agent-chat:rollback',
      schema: rollbackSchema,
      handle: ({ tabId, checkpointId }) => service.rollback(tabId, checkpointId)
    })
  ]
}

function historyRoutes(service: AgentChatService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'agent-chat:history-list',
      schema: historyListSchema,
      handle: ({ projectId, domain, chatId }) => service.historyList(projectId, domain, chatId)
    }),
    defineRoute({
      channel: 'agent-chat:history-get',
      schema: conversationIdSchema,
      handle: ({ conversationId }) => service.historyGet(conversationId)
    }),
    defineRoute({
      channel: 'agent-chat:history-save',
      schema: historySaveSchema,
      handle: (record) => service.historySave(record)
    }),
    defineRoute({
      channel: 'agent-chat:history-delete',
      schema: conversationIdSchema,
      handle: ({ conversationId }) => service.historyDelete(conversationId)
    })
  ]
}

export function agentChatRoutes(service: AgentChatService): AnyRoute[] {
  return [...sessionRoutes(service), ...historyRoutes(service)]
}
