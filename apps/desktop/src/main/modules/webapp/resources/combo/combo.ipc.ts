import { defineRoute, type AnyRoute } from '../../../../ipc/router'
import { approve } from '../../webapp.approve'
import type { WebappContext } from '../../webapp.context'
import { idSchema } from '../resources.schema'
import {
  comboActSchema,
  comboApplyReviewSchema,
  comboCreateSchema,
  comboDetailSchema,
  comboExemptSchema,
  comboListSchema,
  comboUpdateSchema,
  confirmUnionSchema,
  coreInfoSchema,
  ownerUnionSchema,
  partnerItemsSchema,
  peItemsSchema
} from './combo.schema'
import type { ComboPageService } from './combo.service'

function readRoutes({ gate }: WebappContext, page: ComboPageService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'combo:list',
      schema: comboListSchema,
      handle: (query) => gate.read((c) => c.resources.combo.list(query))
    }),
    defineRoute({
      channel: 'combo:detail',
      schema: comboDetailSchema,
      handle: ({ id, inviteToken }) => page.detail(id, inviteToken)
    }),
    defineRoute({
      channel: 'combo:feedback',
      schema: idSchema,
      handle: ({ id }) => page.feedback(id)
    }),
    defineRoute({
      channel: 'combo:pe-items',
      schema: peItemsSchema,
      handle: (query) => gate.read((c) => c.resources.combo.peItems(query))
    }),
    defineRoute({
      channel: 'combo:core-info',
      schema: coreInfoSchema,
      handle: ({ itemId }) => page.coreInfo(itemId)
    })
  ]
}

// 审核类动作（提审、撤销、自测、加急、上架、定时、免审）在界面上逐项确认后才会调用
function statusRoutes(ctx: WebappContext, page: ComboPageService): AnyRoute[] {
  const { gate } = ctx
  return [
    defineRoute({
      channel: 'combo:create',
      schema: comboCreateSchema,
      handle: ({ input }) => page.create(input)
    }),
    defineRoute({
      channel: 'combo:update',
      schema: comboUpdateSchema,
      handle: ({ id, input }) => page.update(id, input)
    }),
    defineRoute({
      channel: 'combo:apply-review',
      schema: comboApplyReviewSchema,
      handle: ({ id, text, confirmQueue }) =>
        gate.write('changeCombineStatus', (c) =>
          c.resources.combo.applyReview(
            id,
            { text, confirmQueue },
            approve(ctx, id, 'apply_review')
          )
        )
    }),
    defineRoute({
      channel: 'combo:act',
      schema: comboActSchema,
      handle: (request) =>
        gate.write('changeCombineStatus', (c) =>
          c.resources.combo.act(request, approve(ctx, request.id, request.action))
        )
    }),
    defineRoute({
      channel: 'combo:exempt',
      schema: comboExemptSchema,
      handle: ({ id, reason }) =>
        gate.write('putComboExemptReview', (c) =>
          c.resources.combo.exemptWeakOffline(id, reason, approve(ctx, id, 'exempt_review'))
        )
    })
  ]
}

function unionRoutes({ gate }: WebappContext): AnyRoute[] {
  return [
    defineRoute({
      channel: 'combo:to-union',
      schema: idSchema,
      handle: ({ id }) => gate.write('putCombineToUnion', (c) => c.resources.combo.toUnion(id))
    }),
    defineRoute({
      channel: 'combo:owner-union',
      schema: ownerUnionSchema,
      handle: ({ id, action }) =>
        gate.write('putOwnerUnion', (c) => c.resources.combo.ownerUnion(id, action))
    }),
    defineRoute({
      channel: 'combo:confirm-union',
      schema: confirmUnionSchema,
      handle: ({ id, token }) =>
        gate.write('putPartnerUnion', (c) => c.resources.combo.confirmUnion(id, token))
    }),
    defineRoute({
      channel: 'combo:partner-items',
      schema: partnerItemsSchema,
      handle: ({ id, ...change }) =>
        gate.write('putPartnerUnion', (c) => c.resources.combo.partnerItems(id, change))
    }),
    defineRoute({
      channel: 'combo:refresh-link',
      schema: idSchema,
      handle: ({ id }) =>
        gate.write('putRefreshUnionToken', (c) => c.resources.combo.refreshShareLink(id))
    })
  ]
}

/** 整合包的 IPC 路由。 */
export function comboRoutes(ctx: WebappContext, page: ComboPageService): AnyRoute[] {
  return [...readRoutes(ctx, page), ...statusRoutes(ctx, page), ...unionRoutes(ctx)]
}
