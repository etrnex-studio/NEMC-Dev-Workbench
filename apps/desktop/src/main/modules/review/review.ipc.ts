import { ok } from '@workbench/shared'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import { openFileSchema, projectSchema } from './review.schema'
import type { ReviewService } from './review.service'

export function reviewRoutes(service: ReviewService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'review:state',
      schema: projectSchema,
      handle: async ({ projectId }) => ok(await service.state(projectId))
    }),
    defineRoute({
      channel: 'review:start',
      schema: projectSchema,
      handle: ({ projectId }) => service.start(projectId)
    }),
    defineRoute({
      channel: 'review:cancel',
      schema: projectSchema,
      handle: ({ projectId }) => {
        service.cancel(projectId)
        return ok(null)
      }
    }),
    defineRoute({
      channel: 'review:open-file',
      schema: openFileSchema,
      handle: (input) => service.openFile(input)
    })
  ]
}
