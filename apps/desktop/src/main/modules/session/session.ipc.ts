import { z } from 'zod'
import { ok } from '@workbench/shared'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import type { AccountsService } from './accounts.service'
import type { LoginService } from './login.service'
import type { ProfileService } from './profile.service'
import { accountIdSchema, cookieLoginSchema, renameSchema } from './session.schema'

export function sessionRoutes(
  accounts: AccountsService,
  login: LoginService,
  profiles: ProfileService
): AnyRoute[] {
  return [
    defineRoute({
      channel: 'accounts:profile',
      schema: accountIdSchema,
      handle: ({ id }) => profiles.profile(id)
    }),
    defineRoute({
      channel: 'accounts:list',
      schema: z.null(),
      handle: async () => ok(await accounts.view())
    }),
    defineRoute({
      channel: 'accounts:switch',
      schema: accountIdSchema,
      handle: ({ id }) => accounts.switchTo(id)
    }),
    defineRoute({
      channel: 'accounts:rename',
      schema: renameSchema,
      handle: ({ id, alias }) => accounts.rename(id, alias)
    }),
    defineRoute({
      channel: 'accounts:remove',
      schema: accountIdSchema,
      handle: ({ id }) => accounts.remove(id)
    }),
    defineRoute({
      channel: 'session:refresh',
      schema: z.null(),
      handle: async () => ok(await accounts.refresh())
    }),
    defineRoute({
      channel: 'login:cookie',
      schema: cookieLoginSchema,
      handle: ({ header }) => login.withCookie(header)
    }),
    defineRoute({ channel: 'login:official', schema: z.null(), handle: () => login.official() }),
    defineRoute({ channel: 'login:demo', schema: z.null(), handle: () => login.demo() }),
    defineRoute({
      channel: 'login:cancel',
      schema: z.null(),
      handle: () => {
        login.cancel()
        return ok(null)
      }
    })
  ]
}
