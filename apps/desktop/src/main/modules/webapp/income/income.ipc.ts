import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../../ipc/router'
import type { WebappContext } from '../webapp.context'
import {
  advSchema,
  appealSchema,
  applySchema,
  exportSchema,
  expressSchema,
  idSchema,
  itemsSchema,
  orderEventsSchema,
  ordersSchema,
  settlementsSchema
} from './income.schema'
import { createIncomePageService, type IncomePageService } from './income.service'

function viewRoutes({ gate }: WebappContext, page: IncomePageService): AnyRoute[] {
  return [
    defineRoute({ channel: 'income:session', schema: z.null(), handle: () => page.session() }),
    defineRoute({
      channel: 'income:items',
      schema: itemsSchema,
      handle: ({ kind, ...query }) =>
        gate.read((c) => (kind === 'lobby' ? c.income.lobbyItems(query) : c.income.items(query)))
    }),
    defineRoute({
      channel: 'income:adv',
      schema: advSchema,
      handle: (query) => gate.read((c) => c.income.advIncomes(query))
    }),
    defineRoute({
      channel: 'income:orders',
      schema: ordersSchema,
      handle: ({ kind, itemId, ...query }) =>
        gate.read((c) => c.income.orders({ kind, itemId }, query))
    }),
    defineRoute({
      channel: 'income:export-orders',
      schema: exportSchema,
      handle: (request) => page.exportOrders(request)
    }),
    defineRoute({
      channel: 'income:order-events',
      schema: orderEventsSchema,
      handle: ({ itemId, orderId }) => gate.read((c) => c.income.orderEvents(itemId, orderId))
    })
  ]
}

function settlementRoutes({ gate }: WebappContext, page: IncomePageService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'income:settlement-context',
      schema: z.null(),
      handle: () => page.settlementContext()
    }),
    defineRoute({
      channel: 'income:settlements',
      schema: settlementsSchema,
      handle: (query) => gate.read((c) => c.income.settlements(query))
    }),
    defineRoute({
      channel: 'income:settlement-detail',
      schema: idSchema,
      handle: ({ id }) => gate.read((c) => c.income.settlementDetail(id))
    }),
    defineRoute({
      channel: 'income:upload-invoice',
      schema: z.null(),
      handle: () => page.uploadInvoice()
    }),
    defineRoute({ channel: 'income:apply', schema: applySchema, handle: (r) => page.apply(r) }),
    defineRoute({
      channel: 'income:express',
      schema: expressSchema,
      handle: ({ id, expressId }) =>
        gate.write('putIncomesExpress', (c) => c.income.submitExpress(id, expressId))
    }),
    defineRoute({
      channel: 'income:appeal',
      schema: appealSchema,
      handle: ({ id, reason, detail }) =>
        gate.write('putIncomesAppeal', (c) => c.income.appeal(id, { reason, detail }))
    })
  ]
}

/** 收益管理的 IPC 路由。 */
export function incomeRoutes(ctx: WebappContext): AnyRoute[] {
  const page = createIncomePageService(ctx)
  return [...viewRoutes(ctx, page), ...settlementRoutes(ctx, page)]
}
