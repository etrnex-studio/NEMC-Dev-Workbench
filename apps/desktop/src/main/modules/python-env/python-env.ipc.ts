import { ok } from '@workbench/shared'
import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import type { PythonEnvService } from './python-env.service'

export function pythonEnvRoutes(service: PythonEnvService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'python-env:status',
      schema: z.null(),
      handle: async () => ok(await service.status())
    }),
    defineRoute({
      channel: 'python-env:detect',
      schema: z.null(),
      handle: async () => ok(await service.detect())
    }),
    defineRoute({
      channel: 'python-env:choose-path',
      schema: z.null(),
      handle: () => service.choosePath()
    }),
    defineRoute({
      channel: 'python-env:reset-path',
      schema: z.null(),
      handle: async () => ok(await service.resetPath())
    }),
    defineRoute({
      channel: 'python-env:install',
      schema: z.object({ module: z.enum(['pylint', 'sdk']) }).strict(),
      handle: ({ module }) => service.install(module)
    }),
    defineRoute({
      channel: 'python-env:ensure-pip',
      schema: z.null(),
      handle: () => service.ensurePip()
    }),
    defineRoute({
      channel: 'python-env:cancel-install',
      schema: z.null(),
      handle: () => {
        service.cancelInstall()
        return ok(null)
      }
    })
  ]
}
