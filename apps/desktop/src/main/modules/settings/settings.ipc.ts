import { z } from 'zod'
import { ok } from '@workbench/shared'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import { appSettingsPatchSchema } from './settings.schema'
import type { SettingsService } from './settings.service'

export function settingsRoutes(service: SettingsService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'settings:get',
      schema: z.null(),
      handle: async () => ok(await service.get())
    }),
    defineRoute({
      channel: 'settings:update',
      schema: appSettingsPatchSchema,
      handle: async (patch) => ok(await service.update(patch))
    })
  ]
}
