import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../../ipc/router'
import type { WebappContext } from '../webapp.context'
import { shellTabs } from './shell.service'

/** 上架与资源管理外框的 IPC 路由。 */
export function shellRoutes(ctx: WebappContext): AnyRoute[] {
  return [
    defineRoute({
      channel: 'listing-shell:tabs',
      schema: z.null(),
      handle: () => ctx.gate.read(shellTabs)
    })
  ]
}
