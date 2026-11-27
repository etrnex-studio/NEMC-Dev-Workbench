/** marketing 模块：平台功能页（推广位、周末秒杀、批量赠送、活动）的用例与 IPC。 */
import { activitiesRoutes } from './activities.ipc'
import { createActivitiesPageService } from './activities.service'
import { createBatchGiftPageService } from './batch-gift.service'
import { createFlashSalePageService } from './flash-sale.service'
import { batchGiftRoutes, flashSaleRoutes, sharedRoutes } from './marketing.ipc'
import { createMarketingService, type MarketingDeps } from './marketing.service'
import { promotionRoutes } from './promotion.ipc'
import { createPromotionPageService } from './promotion.service'

export function createMarketingModule(deps: MarketingDeps) {
  const marketing = createMarketingService(deps.gate)
  const routes = [
    ...sharedRoutes(marketing),
    ...promotionRoutes(marketing, createPromotionPageService(marketing, deps.imageSize)),
    ...flashSaleRoutes(marketing, createFlashSalePageService(marketing)),
    ...batchGiftRoutes(marketing, createBatchGiftPageService(marketing, deps.dialogs)),
    ...activitiesRoutes(marketing, createActivitiesPageService(marketing, deps.dialogs))
  ]
  return { routes }
}
