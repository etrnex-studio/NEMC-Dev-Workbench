import { z } from 'zod'
import { fail, ok } from '@workbench/shared'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import {
  agentSchema,
  answerSchema,
  enabledSchema,
  permissionSchema,
  portSchema,
  transportSchema,
  unrestrictedSchema
} from './mcp.schema'
import type { McpService } from './mcp.service'

const none = z.null()

function serverRoutes(service: McpService): AnyRoute[] {
  return [
    defineRoute({ channel: 'mcp:overview', schema: none, handle: () => ok(service.overview()) }),
    defineRoute({
      channel: 'mcp:set-enabled',
      schema: enabledSchema,
      handle: async ({ enabled }) => ok(await service.setEnabled(enabled))
    }),
    defineRoute({
      channel: 'mcp:set-unrestricted',
      schema: unrestrictedSchema,
      handle: async ({ unrestricted }) => ok(await service.setUnrestricted(unrestricted))
    }),
    defineRoute({
      channel: 'mcp:set-port',
      schema: portSchema,
      handle: async ({ port }) => ok(await service.setPort(port))
    }),
    defineRoute({
      channel: 'mcp:rotate-token',
      schema: none,
      handle: async () => ok(await service.rotateToken())
    }),
    defineRoute({
      channel: 'mcp:copy-config',
      schema: transportSchema,
      handle: async ({ transport }) => ok(await service.copyConfig(transport))
    })
  ]
}

function toolRoutes(service: McpService): AnyRoute[] {
  return [
    defineRoute({ channel: 'mcp:tools', schema: none, handle: () => ok(service.tools()) }),
    defineRoute({
      channel: 'mcp:set-permission',
      schema: permissionSchema,
      handle: ({ tools, permission }) => service.setPermission(tools, permission)
    }),
    defineRoute({
      channel: 'mcp:reset-permissions',
      schema: none,
      handle: async () => ok(await service.resetPermissions())
    }),
    defineRoute({
      channel: 'mcp:approvals',
      schema: none,
      handle: () => ok(service.approvals.pending())
    }),
    defineRoute({
      channel: 'mcp:approval-answer',
      schema: answerSchema,
      handle: ({ id, allow }) =>
        service.approvals.answer(id, allow)
          ? ok(null)
          : fail('invalid', '这次调用已经结束（超时或已处理）', { code: 'approval_expired' })
    })
  ]
}

function agentRoutes(service: McpService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'mcp:agents',
      schema: none,
      handle: async () => ok(await service.agents.list())
    }),
    defineRoute({
      channel: 'mcp:agent-install',
      schema: agentSchema,
      handle: ({ id }) => service.agents.install(id)
    }),
    defineRoute({
      channel: 'mcp:agent-remove',
      schema: agentSchema,
      handle: ({ id }) => service.agents.remove(id)
    })
  ]
}

export const mcpRoutes = (service: McpService): AnyRoute[] => [
  ...serverRoutes(service),
  ...toolRoutes(service),
  ...agentRoutes(service)
]
