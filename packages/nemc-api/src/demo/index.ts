/** 演示平台：在内存中按端点路径应答，用于离线体验与界面演示，不访问网络。 */
import { activitiesDemoRoutes } from '../domains/activities/activities.demo'
import { agreementsDemo } from '../domains/agreements/agreements.demo'
import { batchGiftDemoRoutes } from '../domains/batch-gift/batch-gift.demo'
import { flashSaleDemoRoutes } from '../domains/flash-sale/flash-sale.demo'
import { identityDemoRoutes } from '../domains/identity/identity.demo'
import { promotionDemo } from '../domains/promotion/promotion.demo'
import { siteConfigDemoRoutes } from '../domains/site-config/site-config.demo'
import { editorDemoRoutes } from '../domains/editor/editor.demo'
import { EDITOR_DEMO_USER } from '../domains/editor/editor-records.demo'
import { listingDemo } from '../domains/listing/listing.demo'
import { resourcesDemoRoutes } from '../domains/resources/resources.demo'
import { analyticsDemoRoutes } from '../domains/analytics/analytics.demo'
import { INCOME_DEMO_ACCOUNT, incomeDemoRoutes } from '../domains/income/income.demo'
import { communityDemoRoutes } from '../domains/community/community.demo'
import { developerDemo } from '../domains/developer/developer.demo'
import { incentiveDemo } from '../domains/incentive/incentive.demo'
import { couponsDemoRoutes } from '../domains/coupons/coupons.demo'
import { filepickerDemoRoutes } from '../files/filepicker.demo'
import type { FetchLike } from '../transport/transport'
import { routeDemoRequest, type DemoRoute } from './demo-router'
import { createDemoRedSpots } from './red-spots.demo'

export { DEMO_PAY_CODE } from '../domains/batch-gift/batch-gift.demo'

export interface DemoPlatform {
  readonly fetch: FetchLike
}

export interface DemoPlatformOptions {
  /** 模拟网络延迟，默认 120 毫秒。 */
  latencyMs?: number
}

/** 每次调用得到一份独立的内存状态；写操作只改变这份状态。 */
export function createDemoPlatform(options: DemoPlatformOptions = {}): DemoPlatform {
  const redSpots = createDemoRedSpots()
  const promotion = promotionDemo()
  const developer = developerDemo()
  const listing = listingDemo()
  const incentive = incentiveDemo()
  const agreements = agreementsDemo(INCOME_DEMO_ACCOUNT.agreement)
  const routes: DemoRoute[] = [
    ...identityDemoRoutes(() => ({
      ...INCOME_DEMO_ACCOUNT,
      ...EDITOR_DEMO_USER,
      ...listing.userInfo(),
      ...promotion.userInfo(),
      ...developer.userInfo(),
      ...incentive.userInfo(),
      ...agreements.userInfo()
    })),
    ...redSpots.routes,
    ...siteConfigDemoRoutes(),
    ...agreements.routes,
    ...filepickerDemoRoutes(),
    // 组件列表与详情的路径与促销、秒杀的宽泛路径重叠，需要先匹配
    ...listing.routes,
    ...editorDemoRoutes((item) => listing.upsert(item)),
    // 推广券的作品搜索与推广位共用 items/categories/，按 scene 分流，需排在推广位之前
    ...couponsDemoRoutes(),
    ...incentive.routes,
    ...promotion.routes,
    ...flashSaleDemoRoutes(),
    ...batchGiftDemoRoutes(),
    ...activitiesDemoRoutes({ onReviewList: redSpots.clearReviewActivity }),
    // 收益列表的路径较具体，排在其他资源之前，避免被宽泛的路径先匹配
    ...incomeDemoRoutes(),
    ...analyticsDemoRoutes(),
    ...resourcesDemoRoutes(),
    ...communityDemoRoutes(),
    ...developer.routes
  ]
  const latency = options.latencyMs ?? 120
  return {
    fetch: async (url, init) => {
      if (latency > 0) await new Promise((resolve) => setTimeout(resolve, latency))
      const reply = await routeDemoRequest(routes, new URL(url), init)
      const body = typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body)
      return new Response(body, {
        status: 200,
        headers: { ...reply.headers, 'Content-Type': reply.contentType }
      })
    }
  }
}
