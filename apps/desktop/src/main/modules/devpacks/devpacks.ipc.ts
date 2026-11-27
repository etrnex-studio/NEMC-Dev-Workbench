import { ok } from '@workbench/shared'
import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import type { DevPacksService } from './devpacks.service'

const path = z.string().min(1).max(1024)
const byPath = z.object({ path }).strict()
const launchArgs = z.object({ args: z.string().max(2000) }).strict()

/** 没有参数的操作：取消校验、打开官方工作站与统计占用空间。 */
function plainRoutes(service: DevPacksService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'devpacks:cancel-verify',
      schema: z.null(),
      handle: () => {
        service.cancelVerify()
        return ok(null)
      }
    }),
    defineRoute({
      channel: 'devpacks:open-studio',
      schema: z.null(),
      handle: () => service.openStudio()
    }),
    defineRoute({
      channel: 'devpacks:sizes',
      schema: z.null(),
      handle: async () => ok(await service.sizes())
    })
  ]
}

export function devPacksRoutes(service: DevPacksService): AnyRoute[] {
  return [
    ...plainRoutes(service),
    defineRoute({
      channel: 'devpacks:overview',
      schema: z.null(),
      handle: async () => ok(await service.overview())
    }),
    defineRoute({
      channel: 'devpacks:add-dir',
      schema: z.null(),
      handle: () => service.addDir()
    }),
    defineRoute({
      channel: 'devpacks:remove-dir',
      schema: byPath,
      handle: ({ path: p }) => service.removeDir(p)
    }),
    defineRoute({
      channel: 'devpacks:set-default',
      schema: z
        .object({ version: z.string().min(1).max(256), path })
        .strict()
        .nullable(),
      handle: (target) => service.setDefault(target)
    }),
    defineRoute({
      channel: 'devpacks:verify',
      schema: byPath,
      handle: ({ path: p }) => service.verify(p)
    }),
    defineRoute({
      channel: 'devpacks:open-folder',
      schema: byPath,
      handle: ({ path: p }) => service.openFolder(p)
    }),
    defineRoute({
      channel: 'devpacks:launch',
      schema: byPath,
      handle: ({ path: p }) => service.launch(p)
    }),
    defineRoute({
      channel: 'devpacks:set-launch-args',
      schema: launchArgs,
      handle: ({ args }) => service.setLaunchArgs(args)
    })
  ]
}
