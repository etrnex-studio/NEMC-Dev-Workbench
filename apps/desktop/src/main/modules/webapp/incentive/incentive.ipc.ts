import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../../ipc/router'
import type { WebappContext } from '../webapp.context'
import { loadCouponActivities, loadCouponOverview, loadUseContext } from './incentive.coupons'
import {
  activitiesSchema,
  candidatesSchema,
  idSchema,
  joinCouponActivitySchema,
  pageSchema,
  submitItemsSchema,
  useCouponSchema,
  validItemsSchema
} from './incentive.schema'
import { activities, activity, overview } from './incentive.service'

function zoneRoutes({ gate }: WebappContext): AnyRoute[] {
  return [
    defineRoute({
      channel: 'incentive:overview',
      schema: z.null(),
      handle: () => overview(gate)
    }),
    defineRoute({
      channel: 'incentive:activities',
      schema: activitiesSchema,
      handle: (query) => gate.read((c) => activities(c, query))
    }),
    defineRoute({
      channel: 'incentive:activity',
      schema: idSchema,
      handle: ({ id }) => gate.read((c) => activity(c, id))
    }),
    defineRoute({
      channel: 'incentive:history',
      schema: pageSchema,
      handle: (page) => gate.read((c) => c.incentive.history(page))
    })
  ]
}

function signUpRoutes({ gate }: WebappContext): AnyRoute[] {
  return [
    defineRoute({
      channel: 'incentive:sign-up',
      schema: idSchema,
      handle: ({ id }) => gate.write('signUpActivity', (c) => c.incentive.signUp(id))
    }),
    defineRoute({
      channel: 'incentive:valid-items',
      schema: validItemsSchema,
      handle: ({ id, ...query }) => gate.read((c) => c.incentive.validItems(id, query))
    }),
    defineRoute({
      channel: 'incentive:submit-items',
      schema: submitItemsSchema,
      handle: ({ id, action, itemIds }) =>
        gate.write('submitActivityItem', (c) => c.incentive.submitItems(id, action, itemIds))
    })
  ]
}

function couponRoutes({ gate }: WebappContext): AnyRoute[] {
  return [
    defineRoute({
      channel: 'coupon:overview',
      schema: z.null(),
      handle: () => gate.read(loadCouponOverview)
    }),
    defineRoute({
      channel: 'coupon:list',
      schema: pageSchema,
      handle: (page) => gate.read((c) => c.coupons.coupons(page))
    }),
    defineRoute({
      channel: 'coupon:use-context',
      schema: z.null(),
      handle: () => gate.read(loadUseContext)
    }),
    defineRoute({
      channel: 'coupon:candidates',
      schema: candidatesSchema,
      handle: ({ keyword }) => gate.read((c) => c.coupons.candidates(keyword))
    }),
    defineRoute({
      channel: 'coupon:use',
      schema: useCouponSchema,
      handle: (input) => gate.write('postUseCoupon', (c) => c.coupons.use(input))
    }),
    defineRoute({
      channel: 'coupon:usages',
      schema: pageSchema,
      handle: (page) => gate.read((c) => c.coupons.usages(page))
    }),
    defineRoute({
      channel: 'coupon:effect',
      schema: idSchema,
      handle: ({ id }) => gate.read((c) => c.coupons.effect(id))
    })
  ]
}

function couponActivityRoutes({ gate }: WebappContext): AnyRoute[] {
  return [
    defineRoute({
      channel: 'coupon-activity:list',
      schema: z.null(),
      handle: () => gate.read(loadCouponActivities)
    }),
    defineRoute({
      channel: 'coupon-activity:join',
      schema: joinCouponActivitySchema,
      handle: ({ activityId, discount }) =>
        gate.write('joinCouponActivity', (c) => c.coupons.joinActivity(activityId, discount))
    })
  ]
}

/** 活跃激励专区、作品推广券与折扣券活动的 IPC 路由。 */
export function incentiveRoutes(ctx: WebappContext): AnyRoute[] {
  return [
    ...zoneRoutes(ctx),
    ...signUpRoutes(ctx),
    ...couponRoutes(ctx),
    ...couponActivityRoutes(ctx)
  ]
}
