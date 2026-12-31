import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import type { ActivitiesPageService } from './activities.service'
import {
  discountCancelSchema,
  discountJoinSchema,
  groupSchema,
  idSchema,
  reviewJoinSchema,
  reviewListSchema,
  uploadDataSchema,
  uploadKindSchema
} from './marketing.schema'
import type { MarketingService } from './marketing.service'

function discountRoutes(m: MarketingService, page: ActivitiesPageService): AnyRoute[] {
  return [
    defineRoute({ channel: 'discount:current', schema: z.null(), handle: () => page.discount() }),
    defineRoute({
      channel: 'discount:group',
      schema: groupSchema,
      handle: ({ activityId, moduleId }) => page.discountGroup(activityId, moduleId)
    }),
    defineRoute({
      channel: 'discount:join',
      schema: discountJoinSchema,
      handle: (input) =>
        m.write('joinDiscountActivityItem', (c) => c.activities.joinDiscount(input))
    }),
    defineRoute({
      channel: 'discount:cancel',
      schema: discountCancelSchema,
      handle: ({ activityId, itemId }) =>
        m.write('cancelJoinDiscountActivity', (c) =>
          c.activities.cancelDiscount(activityId, itemId)
        )
    })
  ]
}

function reviewRoutes(page: ActivitiesPageService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'review-activity:list',
      schema: reviewListSchema,
      handle: ({ start, span }) => page.reviewList(start, span)
    }),
    defineRoute({
      channel: 'review-activity:detail',
      schema: idSchema,
      handle: ({ id }) => page.reviewDetail(id)
    }),
    defineRoute({
      channel: 'review-activity:module',
      schema: groupSchema,
      handle: ({ activityId, moduleId }) => page.reviewModule(activityId, moduleId)
    }),
    defineRoute({
      channel: 'review-activity:upload',
      schema: uploadKindSchema,
      handle: ({ kind }) => page.upload(kind)
    }),
    defineRoute({
      channel: 'review-activity:upload-data',
      schema: uploadDataSchema,
      handle: (input) => page.uploadData(input)
    }),
    defineRoute({
      channel: 'review-activity:join',
      schema: reviewJoinSchema,
      handle: (request) => page.join(request)
    })
  ]
}

export function activitiesRoutes(m: MarketingService, page: ActivitiesPageService): AnyRoute[] {
  return [...discountRoutes(m, page), ...reviewRoutes(page)]
}
