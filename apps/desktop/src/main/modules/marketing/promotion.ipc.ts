import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import {
  amountSchema,
  auctionHistorySchema,
  contentSearchSchema,
  eligibilitySchema,
  idSchema,
  imageUploadSchema,
  invoiceSchema,
  myApplicationsSchema,
  positionApplicationsSchema,
  submitHotItemSchema,
  submitSchema,
  templatesSchema,
  updateHotItemSchema,
  updateSchema
} from './marketing.schema'
import type { MarketingService } from './marketing.service'
import type { PromotionPageService } from './promotion.service'

function readRoutes(m: MarketingService, page: PromotionPageService): AnyRoute[] {
  return [
    defineRoute({ channel: 'promotion:overview', schema: z.null(), handle: () => page.overview() }),
    defineRoute({
      channel: 'promotion:eligibility',
      schema: eligibilitySchema,
      handle: ({ target, mode }) => m.read((c) => c.promotion.eligibility(target, mode))
    }),
    defineRoute({
      channel: 'promotion:search-content',
      schema: contentSearchSchema,
      handle: ({ category, ...q }) => m.read((c) => c.promotion.searchContent(category, q))
    }),
    defineRoute({
      channel: 'promotion:position-applications',
      schema: positionApplicationsSchema,
      handle: ({ positionId, weekStart, start, span }) =>
        m.read((c) => c.promotion.positionApplications(positionId, weekStart, { start, span }))
    }),
    defineRoute({
      channel: 'promotion:my-applications',
      schema: myApplicationsSchema,
      handle: ({ platform, mode, start, span }) =>
        page.myApplications(platform, mode, { start, span })
    }),
    defineRoute({
      channel: 'promotion:templates',
      schema: templatesSchema,
      handle: ({ platform }) => page.templates(platform)
    }),
    defineRoute({
      channel: 'promotion:report',
      schema: idSchema,
      handle: ({ id }) => m.read((c) => c.promotion.report(id))
    }),
    defineRoute({
      channel: 'promotion:auction-history',
      schema: auctionHistorySchema,
      handle: ({ positionId, query, start, span }) =>
        m.read((c) => c.promotion.auctionHistory(positionId, query, { start, span }))
    })
  ]
}

function applicationRoutes(page: PromotionPageService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'promotion:upload-image',
      schema: imageUploadSchema,
      handle: (image) => page.uploadImage(image)
    }),
    defineRoute({
      channel: 'promotion:submit',
      schema: submitSchema,
      handle: ({ input, confirmRepeat }) => page.submit(input, confirmRepeat)
    }),
    defineRoute({
      channel: 'promotion:update',
      schema: updateSchema,
      handle: ({ id, input }) => page.update(id, input)
    }),
    defineRoute({
      channel: 'promotion:switch-to-auction',
      schema: updateSchema,
      handle: ({ id, input }) => page.switchToAuction(id, input)
    }),
    defineRoute({
      channel: 'promotion:submit-hot-item',
      schema: submitHotItemSchema,
      handle: ({ input, confirmRepeat }) => page.submitHotItem(input, confirmRepeat)
    }),
    defineRoute({
      channel: 'promotion:update-hot-item',
      schema: updateHotItemSchema,
      handle: ({ id, input }) => page.updateHotItem(id, input)
    })
  ]
}

function moneyRoutes(m: MarketingService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'promotion:pay-deposit',
      schema: amountSchema,
      handle: ({ amount }) => m.write('postAuctionDeposit', (c) => c.promotion.payDeposit(amount))
    }),
    defineRoute({
      channel: 'promotion:pay-auction',
      schema: idSchema,
      handle: ({ id }) => m.write('payAuction', (c) => c.promotion.payAuction(id))
    }),
    defineRoute({
      channel: 'promotion:refund-deposit',
      schema: z.null(),
      handle: () => m.write('refundDeposit', (c) => c.promotion.refundDeposit())
    }),
    defineRoute({
      channel: 'promotion:apply-invoice',
      schema: invoiceSchema,
      handle: ({ id, invoice }) =>
        m.write('postApplyInvoice', (c) => c.promotion.applyInvoice(id, invoice))
    })
  ]
}

export function promotionRoutes(m: MarketingService, page: PromotionPageService): AnyRoute[] {
  return [...readRoutes(m, page), ...applicationRoutes(page), ...moneyRoutes(m)]
}
