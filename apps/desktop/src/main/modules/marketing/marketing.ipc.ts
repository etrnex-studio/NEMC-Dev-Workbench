import { z } from 'zod'
import { ok } from '@workbench/shared'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import type { BatchGiftPageService } from './batch-gift.service'
import type { FlashSalePageService } from './flash-sale.service'
import {
  answerSchema,
  batchGiftOrdersSchema,
  flashSaleApplySchema,
  flashSaleItemSchema,
  idSchema,
  payCodeSchema,
  typeSchema
} from './marketing.schema'
import type { MarketingService } from './marketing.service'

export function sharedRoutes(m: MarketingService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'marketing:context',
      schema: z.null(),
      handle: async () => ok(await m.context())
    }),
    defineRoute({
      channel: 'agreements:get',
      schema: typeSchema,
      handle: ({ type }) => m.agreement(type)
    }),
    defineRoute({
      channel: 'agreements:answer',
      schema: answerSchema,
      handle: ({ type, agree }) =>
        m.write('postAgreementReaded', (c) => c.agreements.answer(type, agree))
    })
  ]
}

export function flashSaleRoutes(m: MarketingService, page: FlashSalePageService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'flash-sale:calendar',
      schema: z.null(),
      handle: () => page.calendar()
    }),
    defineRoute({
      channel: 'flash-sale:find-item',
      schema: flashSaleItemSchema,
      handle: ({ itemId }) => page.findItem(itemId)
    }),
    defineRoute({
      channel: 'flash-sale:apply',
      schema: flashSaleApplySchema,
      handle: (input) => m.write('postFlashSaleApply', (c) => c.flashSale.apply(input))
    }),
    defineRoute({
      channel: 'flash-sale:history',
      schema: z.null(),
      handle: () => m.read((c) => c.flashSale.history())
    })
  ]
}

export function batchGiftRoutes(m: MarketingService, page: BatchGiftPageService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'batch-gift:orders',
      schema: batchGiftOrdersSchema,
      handle: ({ query, start, span }) => m.read((c) => c.batchGift.orders(query, { start, span }))
    }),
    defineRoute({
      channel: 'batch-gift:detail',
      schema: idSchema,
      handle: ({ id }) => m.read((c) => c.batchGift.detail(id))
    }),
    defineRoute({
      channel: 'batch-gift:save-template',
      schema: z.null(),
      handle: () => page.saveTemplate()
    }),
    defineRoute({
      channel: 'batch-gift:export-detail',
      schema: idSchema,
      handle: ({ id }) => page.exportDetail(id)
    }),
    defineRoute({ channel: 'batch-gift:create', schema: z.null(), handle: () => page.create() }),
    defineRoute({
      channel: 'batch-gift:send-code',
      schema: idSchema,
      handle: ({ id }) => m.write('sendBatchGiftPayCode', (c) => c.batchGift.sendPayCode(id))
    }),
    defineRoute({
      channel: 'batch-gift:pay',
      schema: payCodeSchema,
      handle: ({ id, code }) => m.write('confirmBatchGiftPay', (c) => c.batchGift.pay(id, code))
    }),
    defineRoute({
      channel: 'batch-gift:remove',
      schema: idSchema,
      handle: ({ id }) => m.write('deleteBatchGiftOrder', (c) => c.batchGift.remove(id))
    })
  ]
}
