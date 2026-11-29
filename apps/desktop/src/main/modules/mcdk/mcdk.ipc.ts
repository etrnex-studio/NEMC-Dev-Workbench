import { ok } from '@workbench/shared'
import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import { mcdkOptionsSchema } from './mcdk.options.schema'
import type { McdkOptionsService } from './mcdk.options.service'
import type { McdkService } from './mcdk.service'

function optionRoutes(options: McdkOptionsService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'mcdk:options',
      schema: z.null(),
      handle: async () => ok(await options.get())
    }),
    defineRoute({
      channel: 'mcdk:options-update',
      schema: mcdkOptionsSchema,
      handle: async (input) => ok(await options.update(input))
    }),
    defineRoute({
      channel: 'mcdk:options-choose',
      schema: z.object({ target: z.enum(['skin', 'pluginDir', 'pluginFile']) }).strict(),
      handle: ({ target }) => options.choose(target)
    }),
    defineRoute({
      channel: 'mcdk:options-reset',
      schema: z.null(),
      handle: async () => ok(await options.reset())
    })
  ]
}

const cliSchema = z
  .object({
    args: z.array(z.string().max(4096)).min(1).max(64),
    cwd: z.string().min(1).max(1024).nullable().optional(),
    timeoutMs: z.number().int().min(1000).max(180_000).optional()
  })
  .strict()

export function mcdkRoutes(service: McdkService, options: McdkOptionsService): AnyRoute[] {
  return [
    ...optionRoutes(options),
    defineRoute({
      channel: 'mcdk:cli',
      schema: cliSchema,
      handle: (input) => service.execCli(input)
    }),
    defineRoute({
      channel: 'mcdk:status',
      schema: z.null(),
      handle: async () => ok(await service.status())
    }),
    defineRoute({
      channel: 'mcdk:detect',
      schema: z.null(),
      handle: async () => ok(await service.detect())
    }),
    defineRoute({
      channel: 'mcdk:choose-path',
      schema: z.null(),
      handle: () => service.choosePath()
    }),
    defineRoute({
      channel: 'mcdk:reset-path',
      schema: z.null(),
      handle: async () => ok(await service.resetPath())
    }),
    defineRoute({ channel: 'mcdk:download', schema: z.null(), handle: () => service.download() }),
    defineRoute({ channel: 'mcdk:check-update', schema: z.null(), handle: () => service.update() }),
    defineRoute({
      channel: 'mcdk:open-folder',
      schema: z.null(),
      handle: () => service.openFolder()
    })
  ]
}
