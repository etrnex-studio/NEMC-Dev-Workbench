import { ok } from '@workbench/shared'
import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import type { GitService } from './git.service'

export function gitRoutes(service: GitService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'git:detect',
      schema: z.null(),
      handle: async () => ok(await service.detect({ forceRefresh: true }))
    }),
    defineRoute({
      channel: 'git:reset-path',
      schema: z.null(),
      handle: async () => ok(await service.resetPath())
    }),
    defineRoute({
      channel: 'git:choose-path',
      schema: z.null(),
      handle: () => service.choosePath()
    })
  ]
}
