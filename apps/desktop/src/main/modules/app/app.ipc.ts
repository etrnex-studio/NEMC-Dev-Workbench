import { z } from 'zod'
import { ok } from '@workbench/shared'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import type { AppService } from './app.service'

export function appRoutes(service: AppService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'app:get-info',
      schema: z.null(),
      handle: () => ok(service.getInfo())
    }),
    defineRoute({
      channel: 'app:get-licenses',
      schema: z.null(),
      handle: async () => ok(await service.getLicenses())
    }),
    defineRoute({
      channel: 'app:open-external',
      schema: z.object({ url: z.string().max(2048) }).strict(),
      handle: ({ url }) => service.openExternal(url)
    }),
    defineRoute({
      channel: 'app:quit-decide',
      schema: z.object({ action: z.enum(['cancel', 'quit', 'stop-and-quit']) }).strict(),
      handle: ({ action }) => service.decideQuit(action)
    })
  ]
}
