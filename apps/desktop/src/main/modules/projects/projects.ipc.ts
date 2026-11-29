import { ok } from '@workbench/shared'
import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import {
  appearanceSchema,
  bindingUuidsSchema,
  bindPlanSchema,
  bindSchema,
  cloneSchema,
  commitSchema,
  createSchema,
  deleteSchema,
  exportSchema,
  idSchema,
  importSchema,
  infoSchema,
  listEntrySchema,
  packAddSchema,
  packRemoveSchema,
  worldCreateSchema,
  worldIconSchema,
  worldUpdateSchema,
  packsSchema,
  planArchiveSchema,
  platformFetchSchema,
  publishSchema,
  registerSchema,
  relationSchema,
  remoteSchema,
  scanSchema,
  uuidPerComponentSchema,
  uuidPlanSchema,
  uuidRegenerateSchema
} from './projects.schema'
import type { ProjectsService } from './projects.service'

function listRoutes(s: ProjectsService): AnyRoute[] {
  return [
    defineRoute({ channel: 'projects:overview', schema: z.null(), handle: () => s.overview() }),
    defineRoute({ channel: 'projects:get', schema: idSchema, handle: ({ id }) => s.get(id) }),
    defineRoute({ channel: 'projects:peek', schema: idSchema, handle: ({ id }) => s.peek(id) }),
    defineRoute({ channel: 'projects:remove', schema: idSchema, handle: ({ id }) => s.remove(id) }),
    defineRoute({
      channel: 'projects:delete',
      schema: deleteSchema,
      handle: ({ id, confirmName, stopRunning }) => s.delete(id, confirmName, stopRunning)
    }),
    defineRoute({
      channel: 'projects:relocate',
      schema: idSchema,
      handle: ({ id }) => s.relocate(id)
    }),
    defineRoute({ channel: 'projects:repair', schema: idSchema, handle: ({ id }) => s.repair(id) }),
    defineRoute({
      channel: 'projects:open-folder',
      schema: idSchema,
      handle: ({ id }) => s.openFolder(id)
    }),
    defineRoute({
      channel: 'projects:open-editor',
      schema: idSchema,
      handle: ({ id }) => s.openEditor(id)
    }),
    defineRoute({ channel: 'projects:links', schema: z.null(), handle: () => s.links() })
  ]
}

function createRoutes(s: ProjectsService): AnyRoute[] {
  return [
    defineRoute({ channel: 'projects:create', schema: createSchema, handle: (i) => s.create(i) }),
    defineRoute({
      channel: 'projects:plan-register',
      schema: z.null(),
      handle: () => s.planRegister()
    }),
    defineRoute({
      channel: 'projects:register',
      schema: registerSchema,
      handle: (input) => s.register(input)
    }),
    defineRoute({
      channel: 'projects:plan-archive',
      schema: planArchiveSchema,
      handle: ({ componentId }) => s.planArchive(componentId)
    }),
    defineRoute({
      channel: 'projects:platform-fetch',
      schema: platformFetchSchema,
      handle: ({ componentId }) => s.platformFetch(componentId)
    }),
    defineRoute({
      channel: 'projects:import-archive',
      schema: registerSchema,
      handle: (input) => s.importArchive(input)
    }),
    defineRoute({
      channel: 'projects:clone',
      schema: cloneSchema,
      handle: ({ url }) => s.clone(url)
    }),
    defineRoute({
      channel: 'projects:clone-cancel',
      schema: z.null(),
      handle: () => {
        s.cancelClone()
        return ok(null)
      }
    }),
    defineRoute({
      channel: 'projects:mcstudio-scan',
      schema: scanSchema,
      handle: ({ choose }) => s.scanMcStudio(choose)
    }),
    defineRoute({
      channel: 'projects:mcstudio-import',
      schema: importSchema,
      handle: (input) => s.importMcStudio(input)
    })
  ]
}

function vcsRoutes(s: ProjectsService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'projects:git-init',
      schema: idSchema,
      handle: ({ id }) => s.gitInit(id)
    }),
    defineRoute({
      channel: 'projects:git-commit',
      schema: commitSchema,
      handle: ({ id, message }) => s.gitCommit(id, message)
    }),
    defineRoute({
      channel: 'projects:git-push',
      schema: idSchema,
      handle: ({ id }) => s.gitPush(id)
    }),
    defineRoute({
      channel: 'projects:github-publish',
      schema: publishSchema,
      handle: (input) => s.publishGithub(input)
    }),
    defineRoute({
      channel: 'projects:bind',
      schema: bindPlanSchema,
      handle: ({ id, componentId, planId }) => s.bind(id, componentId, planId)
    }),
    defineRoute({
      channel: 'projects:unbind',
      schema: bindSchema,
      handle: ({ id, componentId }) => s.unbind(id, componentId)
    })
  ]
}

/** 世界与包：改世界、创建世界、世界图标、包列表条目，添加与移除包、同步包列表、重新生成包的 UUID。 */
function worldRoutes(s: ProjectsService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'projects:pack-add',
      schema: packAddSchema,
      handle: ({ id, ...input }) => s.addPack(id, input)
    }),
    defineRoute({
      channel: 'projects:pack-remove',
      schema: packRemoveSchema,
      handle: ({ id, path }) => s.removePack(id, path)
    }),
    defineRoute({
      channel: 'projects:pack-lists-sync',
      schema: idSchema,
      handle: ({ id }) => s.syncPackLists(id)
    }),
    defineRoute({
      channel: 'projects:uuid-plan',
      schema: uuidPlanSchema,
      handle: ({ id, path }) => s.planUuids(id, path)
    }),
    defineRoute({
      channel: 'projects:uuid-regenerate',
      schema: uuidRegenerateSchema,
      handle: ({ id, path, others }) => s.regenerateUuids(id, path, others)
    }),
    defineRoute({
      channel: 'projects:world-update',
      schema: worldUpdateSchema,
      handle: ({ id, ...change }) => s.updateWorld(id, change)
    }),
    defineRoute({
      channel: 'projects:world-create',
      schema: worldCreateSchema,
      handle: ({ id, settings }) => s.createWorld(id, settings)
    }),
    defineRoute({
      channel: 'projects:world-icon',
      schema: worldIconSchema,
      handle: ({ id, source }) => s.setWorldIcon(id, source)
    }),
    defineRoute({
      channel: 'projects:world-list-remove',
      schema: listEntrySchema,
      handle: ({ id, kind, uuid }) => s.removeListEntry(id, kind, uuid)
    })
  ]
}

function projectRoutes(s: ProjectsService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'projects:appearance',
      schema: appearanceSchema,
      handle: ({ id, change }) => s.appearance(id, change)
    }),
    defineRoute({
      channel: 'projects:update-info',
      schema: infoSchema,
      handle: ({ id, ...change }) => s.updateInfo(id, change)
    }),
    defineRoute({
      channel: 'projects:update-packs',
      schema: packsSchema,
      handle: ({ id, ...change }) => s.updatePacks(id, change)
    }),
    defineRoute({
      channel: 'projects:rescan-packs',
      schema: idSchema,
      handle: ({ id }) => s.rescanPacks(id)
    }),
    defineRoute({
      channel: 'projects:set-remote',
      schema: remoteSchema,
      handle: ({ id, url }) => s.setRemote(id, url)
    }),
    defineRoute({
      channel: 'projects:relation-add',
      schema: relationSchema,
      handle: ({ id, target }) => s.addPrerequisite(id, target)
    }),
    defineRoute({
      channel: 'projects:relation-remove',
      schema: relationSchema,
      handle: ({ id, target }) => s.removePrerequisite(id, target)
    }),
    defineRoute({
      channel: 'projects:export',
      schema: exportSchema,
      handle: ({ id, format }) => s.exportProject(id, format)
    }),
    defineRoute({
      channel: 'projects:platform-draft',
      schema: idSchema,
      handle: ({ id }) => s.platformDraft(id)
    }),
    defineRoute({
      channel: 'projects:uuid-per-component',
      schema: uuidPerComponentSchema,
      handle: ({ id, enabled }) => s.setUuidPerComponent(id, enabled)
    }),
    defineRoute({
      channel: 'projects:binding-uuids',
      schema: bindingUuidsSchema,
      handle: ({ id, componentId, mode }) => s.setBindingUuids(id, componentId, mode)
    })
  ]
}

export const projectsRoutes = (service: ProjectsService): AnyRoute[] => [
  ...listRoutes(service),
  ...createRoutes(service),
  ...vcsRoutes(service),
  ...projectRoutes(service),
  ...worldRoutes(service)
]
