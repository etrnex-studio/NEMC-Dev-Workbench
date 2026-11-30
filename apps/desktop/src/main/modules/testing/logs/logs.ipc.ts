import { ok } from '@workbench/shared'
import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../../ipc/router'
import {
  debugPanelSchema,
  historySchema,
  openWindowSchema,
  pinSchema,
  projectSchema,
  readSchema,
  siderSchema,
  sourceIdSchema,
  waitSchema
} from './logs.schema'
import type { LogService } from './logs.service'

export function logRoutes(l: LogService): AnyRoute[] {
  return [
    defineRoute({ channel: 'logs:sources', schema: z.null(), handle: async () => ok(l.sources()) }),
    defineRoute({
      channel: 'logs:read',
      schema: readSchema,
      handle: async (i) => l.read(i.sourceId, i.since)
    }),
    defineRoute({
      channel: 'logs:wait',
      schema: waitSchema,
      handle: (i) => l.wait(i)
    }),
    defineRoute({
      channel: 'logs:history',
      schema: projectSchema,
      handle: (i) => l.history(i.projectId)
    }),
    defineRoute({
      channel: 'logs:open-history',
      schema: historySchema,
      handle: (i) => l.openHistory(i.projectId, i.file)
    }),
    defineRoute({
      channel: 'logs:dismiss',
      schema: sourceIdSchema,
      handle: async (i) => l.dismiss(i.sourceId)
    }),
    defineRoute({
      channel: 'logs:export',
      schema: sourceIdSchema,
      handle: (i) => l.exportSource(i.sourceId)
    }),
    defineRoute({
      channel: 'logs:open-folder',
      schema: sourceIdSchema,
      handle: (i) => l.openFolder(i.sourceId)
    }),
    defineRoute({
      channel: 'logs:open-window',
      schema: openWindowSchema,
      handle: async (i) => l.openWindow(i.sourceId)
    }),
    defineRoute({
      channel: 'logs:debug-panel',
      schema: debugPanelSchema,
      handle: async (i) => l.debugPanel(i.open)
    }),
    defineRoute({
      channel: 'logs:sider',
      schema: siderSchema,
      handle: async (i) => l.sider(i.collapsed, i.resize)
    }),
    defineRoute({
      channel: 'logs:pin',
      schema: pinSchema,
      handle: async (i) => l.pin(i.pinned)
    })
  ]
}
