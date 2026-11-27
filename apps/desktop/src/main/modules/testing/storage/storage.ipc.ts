import { defineRoute, type AnyRoute } from '../../../ipc/router'
import { projectCleanSchema, projectSchema } from './storage.schema'
import type { ProjectStorageService } from './storage.service'

export function projectStorageRoutes(p: ProjectStorageService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'testing:storage',
      schema: projectSchema,
      handle: (i) => p.view(i.projectId)
    }),
    defineRoute({
      channel: 'testing:storage-choose',
      schema: projectSchema,
      handle: (i) => p.choose(i.projectId)
    }),
    defineRoute({
      channel: 'testing:storage-reset',
      schema: projectSchema,
      handle: (i) => p.reset(i.projectId)
    }),
    defineRoute({
      channel: 'testing:storage-clean',
      schema: projectCleanSchema,
      handle: (i) => p.clean(i.projectId, i.target)
    }),
    defineRoute({
      channel: 'testing:storage-open-folder',
      schema: projectSchema,
      handle: (i) => p.open(i.projectId)
    })
  ]
}
