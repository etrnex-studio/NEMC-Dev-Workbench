import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../../ipc/router'
import { exportAnalytics } from './analytics.export'
import {
  chartSchema,
  dateSchema,
  daySchema,
  exportSchema,
  hotSchema,
  itemSchema,
  monthsSchema,
  newBoardSchema,
  pickSchema,
  rangeItemsSchema,
  rangeSchema,
  searchSchema,
  tabRangeSchema,
  tabSchema,
  topSchema
} from './analytics.schema'
import { createAnalyticsPageService, type AnalyticsPageService } from './analytics.service'
import type { WebappContext } from '../webapp.context'

function trackRoutes({ gate }: WebappContext, page: AnalyticsPageService): AnyRoute[] {
  return [
    defineRoute({ channel: 'analytics:context', schema: z.null(), handle: () => page.context() }),
    defineRoute({
      channel: 'analytics:probe',
      schema: tabSchema,
      handle: ({ tab }) => page.probe(tab)
    }),
    defineRoute({
      channel: 'analytics:days',
      schema: daySchema,
      handle: ({ tab, ...query }) => gate.read((c) => c.analytics.days(tab, query))
    }),
    defineRoute({
      channel: 'analytics:day-sums',
      schema: tabRangeSchema,
      handle: ({ tab, range }) => gate.read((c) => c.analytics.daySums(tab, range))
    }),
    defineRoute({
      channel: 'analytics:top',
      schema: topSchema,
      handle: ({ tab, ...query }) => gate.read((c) => c.analytics.topItems(tab, query))
    }),
    defineRoute({
      channel: 'analytics:pick',
      schema: pickSchema,
      handle: ({ tab, keyword, start }) =>
        gate.read((c) => c.analytics.pick(tab, { keyword, start, span: 10, scene: true }))
    }),
    defineRoute({
      channel: 'analytics:wishlist',
      schema: rangeItemsSchema,
      handle: (query) => gate.read((c) => c.analytics.wishlist(query))
    }),
    defineRoute({
      channel: 'analytics:wishlist-defaults',
      schema: dateSchema,
      handle: ({ date }) => page.wishlistDefaults(date)
    }),
    defineRoute({
      channel: 'analytics:wishlist-seen',
      schema: z.null(),
      handle: () => page.wishlistSeen()
    })
  ]
}

function reportRoutes(ctx: WebappContext, page: AnalyticsPageService): AnyRoute[] {
  const { gate } = ctx
  return [
    defineRoute({
      channel: 'analytics:summary',
      schema: rangeSchema,
      handle: ({ range }) => page.summary(range)
    }),
    defineRoute({
      channel: 'analytics:months',
      schema: monthsSchema,
      handle: ({ tab, ...query }) => gate.read((c) => c.analytics.months(tab, query))
    }),
    defineRoute({
      channel: 'analytics:refunds',
      schema: rangeItemsSchema,
      handle: (query) => gate.read((c) => c.analytics.refunds(query))
    }),
    defineRoute({
      channel: 'analytics:perf-detail',
      schema: rangeItemsSchema,
      handle: (query) => gate.read((c) => c.analytics.performance(query))
    }),
    defineRoute({
      channel: 'analytics:perf-summary',
      schema: rangeItemsSchema,
      handle: (query) => page.perfSummary(query)
    }),
    defineRoute({
      channel: 'analytics:item',
      schema: itemSchema,
      handle: ({ itemId, range }) => page.item(itemId, range)
    }),
    defineRoute({
      channel: 'analytics:export',
      schema: exportSchema,
      handle: (req) => exportAnalytics(ctx, req)
    })
  ]
}

function rankRoutes({ gate }: WebappContext, page: AnalyticsPageService): AnyRoute[] {
  return [
    defineRoute({ channel: 'rank:context', schema: z.null(), handle: () => page.rankContext() }),
    defineRoute({
      channel: 'rank:chart',
      schema: chartSchema,
      handle: ({ board, category }) => gate.read((c) => c.analytics.rankChart(board, category))
    }),
    defineRoute({
      channel: 'rank:hot',
      schema: hotSchema,
      handle: ({ category, start }) => page.rankHot(category, start)
    }),
    defineRoute({
      channel: 'rank:search',
      schema: searchSchema,
      handle: ({ start }) => gate.read((c) => c.analytics.rankSearch({ start, span: 25 }))
    }),
    defineRoute({
      channel: 'rank:new',
      schema: newBoardSchema,
      handle: ({ category, date }) => page.rankNew(category, date)
    })
  ]
}

/** 数据分析与作品榜单的 IPC 路由。 */
export function analyticsRoutes(ctx: WebappContext): AnyRoute[] {
  const page = createAnalyticsPageService(ctx)
  return [...trackRoutes(ctx, page), ...reportRoutes(ctx, page), ...rankRoutes(ctx, page)]
}
