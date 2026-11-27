import { createApprovalRegistry, type ApprovalRegistry } from './approval/approval'
import { withReadCache } from './transport/read-cache'
import {
  createActivitiesService,
  type ActivitiesService
} from './domains/activities/activities.service'
import {
  createAgreementsService,
  type AgreementsService
} from './domains/agreements/agreements.service'
import {
  createBatchGiftService,
  type BatchGiftService
} from './domains/batch-gift/batch-gift.service'
import {
  createFlashSaleService,
  type FlashSaleService
} from './domains/flash-sale/flash-sale.service'
import { createIdentityService, type IdentityService } from './domains/identity'
import {
  createPromotionService,
  type PromotionService
} from './domains/promotion/promotion.service'
import {
  createSiteConfigService,
  type SiteConfigService
} from './domains/site-config/site-config.service'
import { createEditorService, type EditorService } from './domains/editor/editor.service'
import { createListingService, type ListingService } from './domains/listing/listing.service'
import {
  createResourcesService,
  type ResourcesService
} from './domains/resources/resources.service'
import {
  createAnalyticsService,
  type AnalyticsService
} from './domains/analytics/analytics.service'
import { createIncomeService, type IncomeService } from './domains/income/income.service'
import {
  createCommunityService,
  type CommunityService
} from './domains/community/community.service'
import {
  createDeveloperService,
  type DeveloperService
} from './domains/developer/developer.service'
import {
  createIncentiveService,
  type IncentiveService
} from './domains/incentive/incentive.service'
import { createCouponsService, type CouponsService } from './domains/coupons/coupons.service'
import { createFilepicker, type Filepicker } from './files/filepicker'
import { PLATFORM_API_BASE } from './platform'
import { createTransport, type FetchLike, type Transport } from './transport/transport'

export interface NemcClientOptions {
  /** 携带某个账号会话的 fetch；基址固定为 PLATFORM_API_BASE。 */
  fetch: FetchLike
  approvals?: ApprovalRegistry
  timeoutMs?: number
  /** 打开后合并同时发出的相同读请求，并缓存平台常量与配置（transport/read-cache.ts）。 */
  readCache?: boolean
}

export interface NemcClient {
  readonly transport: Transport
  readonly identity: IdentityService
  readonly siteConfig: SiteConfigService
  readonly agreements: AgreementsService
  readonly files: Filepicker
  readonly promotion: PromotionService
  readonly flashSale: FlashSaleService
  readonly batchGift: BatchGiftService
  readonly activities: ActivitiesService
  readonly listing: ListingService
  readonly editor: EditorService
  readonly resources: ResourcesService
  readonly analytics: AnalyticsService
  readonly income: IncomeService
  readonly community: CommunityService
  readonly developer: DeveloperService
  readonly incentive: IncentiveService
  readonly coupons: CouponsService
}

export function createNemcClient(options: NemcClientOptions): NemcClient {
  const approvals = options.approvals ?? createApprovalRegistry()
  const base = createTransport({
    fetch: options.fetch,
    baseUrl: PLATFORM_API_BASE,
    approvals,
    timeoutMs: options.timeoutMs
  })
  const transport = options.readCache ? withReadCache(base) : base
  return {
    transport,
    identity: createIdentityService(transport),
    siteConfig: createSiteConfigService(transport),
    agreements: createAgreementsService(transport),
    files: createFilepicker(transport, options.fetch),
    promotion: createPromotionService(transport),
    flashSale: createFlashSaleService(transport),
    batchGift: createBatchGiftService(transport),
    activities: createActivitiesService(transport),
    listing: createListingService(transport, approvals),
    editor: createEditorService(transport, approvals),
    resources: createResourcesService(transport),
    analytics: createAnalyticsService(transport),
    income: createIncomeService(transport),
    community: createCommunityService(transport),
    developer: createDeveloperService(transport),
    incentive: createIncentiveService(transport),
    coupons: createCouponsService(transport)
  }
}
