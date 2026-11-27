import { z } from 'zod'
import { ok } from '@workbench/shared'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import type { UpdaterService } from './updater.service'

export function updaterRoutes(service: UpdaterService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'updater:status',
      schema: z.null(),
      handle: () => ok(service.status())
    }),
    defineRoute({
      channel: 'updater:check',
      schema: z.null(),
      handle: async () => ok(await service.check())
    }),
    defineRoute({
      channel: 'updater:download',
      schema: z.null(),
      handle: () => service.download()
    }),
    defineRoute({
      channel: 'updater:install',
      schema: z.null(),
      handle: () => service.install()
    })
  ]
}
