import { defineRoute, type AnyRoute } from '../../../../ipc/router'
import { approve, approveTarget } from '../../webapp.approve'
import type { WebappContext } from '../../webapp.context'
import { idSchema } from '../resources.schema'
import {
  candidatesSchema,
  partsSchema,
  personaActSchema,
  personaListSchema,
  personaSaveSchema
} from './persona.schema'
import type { PersonaPageService } from './persona.service'

/** 个性化皮肤的 IPC 路由。 */
export function personaRoutes(ctx: WebappContext, page: PersonaPageService): AnyRoute[] {
  const { gate } = ctx
  return [
    defineRoute({
      channel: 'persona:list',
      schema: personaListSchema,
      handle: (query) => gate.read((c) => c.resources.persona.list(query))
    }),
    defineRoute({
      channel: 'persona:detail',
      schema: idSchema,
      handle: ({ id }) => page.detail(id)
    }),
    defineRoute({
      channel: 'persona:parts',
      schema: partsSchema,
      handle: ({ ids }) => gate.read((c) => c.resources.persona.parts(ids))
    }),
    defineRoute({
      channel: 'persona:candidates',
      schema: candidatesSchema,
      handle: ({ prefix, subTypeId }) =>
        gate.read((c) => c.resources.persona.candidates(prefix, subTypeId))
    }),
    defineRoute({
      channel: 'persona:save',
      schema: personaSaveSchema,
      handle: ({ id, input }) => page.save(id, input)
    }),
    // 提审、撤销、催促、上架与删除在界面上逐项确认后才会调用
    defineRoute({
      channel: 'persona:act',
      schema: personaActSchema,
      handle: (request) =>
        gate.write('changeSuitStatus', (c) =>
          c.resources.persona.act(request, approve(ctx, request.id, request.action))
        )
    }),
    defineRoute({
      channel: 'persona:remove',
      schema: idSchema,
      handle: ({ id }) =>
        gate.write('deleteItem', (c) =>
          c.resources.persona.remove(
            id,
            approveTarget(ctx, { channel: 'pe_persona', itemId: id, action: 'delete' })
          )
        )
    })
  ]
}
