import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import type { StorageService } from './storage.service'

const categorySchema = z.object({ category: z.enum(['logs', 'cache', 'appLogs']) }).strict()

export function storageRoutes(storage: StorageService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'storage:overview',
      schema: z.null(),
      handle: () => storage.overview()
    }),
    defineRoute({
      channel: 'storage:choose-root',
      schema: z.null(),
      handle: () => storage.chooseRoot()
    }),
    defineRoute({
      channel: 'storage:reset-root',
      schema: z.null(),
      handle: () => storage.resetRoot()
    }),
    defineRoute({
      channel: 'storage:clean',
      schema: categorySchema,
      handle: (i) => storage.clean(i.category)
    }),
    defineRoute({ channel: 'storage:open-folder', schema: z.null(), handle: () => storage.open() })
  ]
}
