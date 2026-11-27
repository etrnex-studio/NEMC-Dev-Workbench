import { ok } from '@workbench/shared'
import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import type { GithubService } from './github.service'

export function githubRoutes(service: GithubService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'github:status',
      schema: z.null(),
      handle: async () => ok(await service.status())
    }),
    defineRoute({
      channel: 'github:login-start',
      schema: z.null(),
      handle: () => service.startLogin()
    }),
    defineRoute({
      channel: 'github:login-wait',
      schema: z.null(),
      handle: () => service.waitLogin()
    }),
    defineRoute({
      channel: 'github:login-cancel',
      schema: z.null(),
      handle: () => {
        service.cancelLogin()
        return ok(null)
      }
    }),
    defineRoute({
      channel: 'github:logout',
      schema: z.null(),
      handle: async () => ok(await service.logout())
    }),
    defineRoute({ channel: 'github:repos', schema: z.null(), handle: () => service.repos() })
  ]
}
