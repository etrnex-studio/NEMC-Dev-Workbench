import { ok } from '@workbench/shared'
import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import type { TracyService } from './tracy.service'

export function tracyRoutes(service: TracyService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'tracy:status',
      schema: z.null(),
      handle: async () => ok(await service.status())
    }),
    defineRoute({
      channel: 'tracy:choose-path',
      schema: z.null(),
      handle: () => service.choosePath()
    }),
    defineRoute({
      channel: 'tracy:reset-path',
      schema: z.null(),
      handle: async () => ok(await service.resetPath())
    }),
    defineRoute({ channel: 'tracy:download', schema: z.null(), handle: () => service.download() }),
    defineRoute({
      channel: 'tracy:open-folder',
      schema: z.null(),
      handle: () => service.openFolder()
    }),
    defineRoute({ channel: 'tracy:open', schema: z.null(), handle: () => service.open(null) })
  ]
}
