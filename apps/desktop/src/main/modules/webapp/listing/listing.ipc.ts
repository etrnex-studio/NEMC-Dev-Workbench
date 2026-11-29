import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../../ipc/router'
import { approve } from '../webapp.approve'
import type { WebappContext } from '../webapp.context'
import { loadBriefs, loadCounts } from './listing.briefs'
import { detailView, pickAttachment } from './listing.detail'
import {
  applyReviewSchema,
  briefsSchema,
  candidatesSchema,
  changePriceSchema,
  countsSchema,
  depositSchema,
  exemptWeakOfflineSchema,
  idSchema,
  listSchema,
  lobbyConfigSchema,
  onlineSchema,
  perfServiceSchema,
  playPlanSchema,
  reasonSchema,
  selfTestSchema,
  sortKeySchema
} from './listing.schema'
import {
  feedbackView,
  listPage,
  rowsByIds,
  loadContext,
  loadPlayPlanAgreement,
  playPlanCandidates,
  priceAdjustView
} from './listing.service'

function readRoutes(ctx: WebappContext): AnyRoute[] {
  const { gate } = ctx
  return [
    defineRoute({
      channel: 'listing:context',
      schema: z.null(),
      handle: () => loadContext(gate)
    }),
    defineRoute({
      channel: 'listing:list',
      schema: listSchema,
      handle: (query) => gate.read((c) => listPage(c, query))
    }),
    defineRoute({
      channel: 'listing:counts',
      schema: countsSchema,
      handle: (request) => gate.read((c) => loadCounts(c, request))
    }),
    defineRoute({
      channel: 'listing:briefs',
      schema: briefsSchema,
      handle: ({ ids }) => gate.read((c) => loadBriefs(c, ids))
    }),
    defineRoute({
      channel: 'listing:rows',
      schema: briefsSchema,
      handle: ({ ids }) => gate.read((c) => rowsByIds(c, ids))
    }),
    defineRoute({
      channel: 'listing:detail',
      schema: idSchema,
      handle: ({ id }) => gate.read((c) => detailView(c, id))
    }),
    defineRoute({
      channel: 'listing:feedback',
      schema: idSchema,
      handle: ({ id }) => gate.read((c) => feedbackView(c, id))
    }),
    defineRoute({
      channel: 'listing:maintain-items',
      schema: z.null(),
      handle: () => gate.read((c) => c.listing.maintainItems())
    }),
    defineRoute({
      channel: 'listing:price-info',
      schema: idSchema,
      handle: ({ id }) => gate.read((c) => priceAdjustView(c, id))
    })
  ]
}

function playPlanRoutes(ctx: WebappContext): AnyRoute[] {
  const { gate } = ctx
  return [
    defineRoute({
      channel: 'listing:play-plan-candidates',
      schema: candidatesSchema,
      handle: (query) => gate.read((c) => playPlanCandidates(c, query))
    }),
    defineRoute({
      channel: 'listing:play-plan-agreement',
      schema: z.null(),
      handle: () => loadPlayPlanAgreement(gate)
    }),
    defineRoute({
      channel: 'listing:join-play-plan',
      schema: playPlanSchema,
      handle: (join) => gate.write('postPlayPlanByIds', (c) => c.listing.joinPlayPlan(join))
    })
  ]
}

function reviewRoutes(ctx: WebappContext): AnyRoute[] {
  const { gate } = ctx
  return [
    defineRoute({
      channel: 'listing:apply-review',
      schema: applyReviewSchema,
      handle: ({ id, input }) =>
        gate.write('changeItemStatus', (c) =>
          c.listing.applyReview(id, input, approve(ctx, id, 'apply_review'))
        )
    }),
    defineRoute({
      channel: 'listing:cancel-review',
      schema: idSchema,
      handle: ({ id }) =>
        gate.write('changeItemStatus', (c) =>
          c.listing.cancelReview(id, approve(ctx, id, 'cancel_review'))
        )
    }),
    defineRoute({
      channel: 'listing:self-test',
      schema: selfTestSchema,
      handle: ({ id, ...options }) =>
        gate.write('changeItemStatus', (c) =>
          c.listing.selfTest(id, options, approve(ctx, id, 'self-test-apply'))
        )
    }),
    defineRoute({
      channel: 'listing:cancel-self-test',
      schema: idSchema,
      handle: ({ id }) =>
        gate.write('changeItemStatus', (c) =>
          c.listing.cancelSelfTest(id, approve(ctx, id, 'cancel_self_test'))
        )
    }),
    defineRoute({
      channel: 'listing:urgent',
      schema: reasonSchema,
      handle: ({ id, reason }) =>
        gate.write('applyUrgent', (c) =>
          c.listing.urgent(id, reason, approve(ctx, id, 'urgent-admin'))
        )
    }),
    defineRoute({
      channel: 'listing:perf-exempt',
      schema: reasonSchema,
      handle: ({ id, reason }) =>
        gate.write('itemPerfReviewPassApply', (c) =>
          c.listing.perfExempt(id, reason, approve(ctx, id, 'apply-exempt-perf-review'))
        )
    })
  ]
}

function saleRoutes(ctx: WebappContext): AnyRoute[] {
  const { gate } = ctx
  return [
    defineRoute({
      channel: 'listing:online',
      schema: onlineSchema,
      handle: ({ id, input }) =>
        gate.write('changeItemStatus', (c) =>
          c.listing.online(
            id,
            input,
            approve(ctx, id, input.at === null ? 'online' : 'appoint_online')
          )
        )
    }),
    defineRoute({
      channel: 'listing:cancel-schedule',
      schema: idSchema,
      handle: ({ id }) =>
        gate.write('changeItemStatus', (c) =>
          c.listing.cancelSchedule(id, approve(ctx, id, 'appoint_online'))
        )
    }),
    defineRoute({
      channel: 'listing:exempt-weak-offline',
      schema: exemptWeakOfflineSchema,
      handle: ({ id, reason, syncPc }) =>
        gate.write('putExemptReview', (c) =>
          c.listing.exemptWeakOffline(id, { reason, syncPc }, approve(ctx, id, 'exempt_review'))
        )
    }),
    defineRoute({
      channel: 'listing:delete',
      schema: idSchema,
      handle: ({ id }) =>
        gate.write('deleteItem', (c) => c.listing.remove(id, approve(ctx, id, 'delete')))
    }),
    defineRoute({
      channel: 'listing:change-price',
      schema: changePriceSchema,
      handle: ({ id, change }) =>
        gate.write('postItemPrice', (c) => c.listing.changePrice(id, change))
    }),
    defineRoute({
      channel: 'listing:create-deposit',
      schema: depositSchema,
      handle: ({ amount }) =>
        gate.write('postDepositCreate', (c) => c.promotion.createDepositOrder(amount, 'deposit'))
    })
  ]
}

function manageRoutes(ctx: WebappContext): AnyRoute[] {
  const { gate } = ctx
  return [
    defineRoute({
      channel: 'listing:copy',
      schema: idSchema,
      handle: ({ id }) => gate.write('postItemCopy', (c) => c.listing.copy(id))
    }),
    defineRoute({
      channel: 'listing:perf-service',
      schema: perfServiceSchema,
      handle: ({ id, input }) =>
        gate.write('itemPerfServiceApply', (c) => c.listing.perfService(id, input))
    }),
    defineRoute({
      channel: 'listing:pick-attachment',
      schema: z.null(),
      handle: () => pickAttachment(ctx)
    }),
    defineRoute({
      channel: 'listing:lobby-config',
      schema: lobbyConfigSchema,
      handle: ({ id, config }) =>
        gate.write('postlobbyConfig', (c) => c.listing.lobbyConfig(id, config))
    }),
    defineRoute({
      channel: 'listing:sort-key',
      schema: sortKeySchema,
      handle: ({ id, change }) => gate.write('postStorageKey', (c) => c.listing.sortKey(id, change))
    })
  ]
}

/** 手机版组件上架管理的 IPC 路由。 */
export function listingRoutes(ctx: WebappContext): AnyRoute[] {
  return [
    ...readRoutes(ctx),
    ...playPlanRoutes(ctx),
    ...reviewRoutes(ctx),
    ...saleRoutes(ctx),
    ...manageRoutes(ctx)
  ]
}
