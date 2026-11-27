/** @workbench/nemc-api：开发者平台网页接口客户端，职责与边界见 docs/architecture/source-layout.md §4.2。 */
export { createApprovalRegistry } from './approval/approval'
export type { ApprovalRegistry, ApprovalTarget, ReviewApproval } from './approval/approval'
export { createTransport } from './transport/transport'
export type {
  DownloadedFile,
  FetchLike,
  RequestOptions,
  Transport,
  TransportOptions
} from './transport/transport'
export { endpoints } from './endpoints/endpoints.gen'
export type { Endpoint, EndpointBoard, HttpMethod, PathArg } from './endpoints/endpoint'
export { createNemcClient } from './client'
export type { NemcClient, NemcClientOptions } from './client'
export {
  LOGIN_NAVIGATION_SUFFIXES,
  PLATFORM_API_BASE,
  PLATFORM_LOGIN_URL,
  SESSION_COOKIE_DOMAIN,
  SESSION_COOKIE_URL,
  SESSION_LIFETIME_SECONDS,
  SIGNED_IN_ROUTES,
  UPLOAD_ENDPOINTS,
  WEBAPP_ORIGIN,
  WEBAPP_ORIGIN_URLS
} from './platform'
export type { Page, PageQuery } from './mapping/read'
export type {
  AccountChannel,
  AccountProfile,
  AvatarReview,
  AccountRestriction,
  IdentityService,
  IdentityStatus,
  PlatformAccount
} from './domains/identity'
export type { Agreement, AgreementsService } from './domains/agreements/agreements.service'
export type { SiteConfigService } from './domains/site-config/site-config.service'
export { uploadVoucher } from './files/filepicker'
export type { Filepicker, UploadedFile, UploadOptions } from './files/filepicker'
export type { ActivitiesService } from './domains/activities/activities.service'
export type * from './domains/activities/activities.types'
export { PROMOTION_SLOTS } from './domains/promotion/slots'
export { displayStatus as promotionDisplayStatus } from './domains/promotion/promotion.mapper'
export type { PromotionService, SubmitOutcome } from './domains/promotion/promotion.service'
export type * from './domains/promotion/promotion.types'
export {
  candidateDates,
  FLASH_SALE_RULES,
  isDateFull,
  isQuantityValid,
  itemIneligibility,
  toFlashSaleDate
} from './domains/flash-sale/rules'
export type { ItemIneligibility } from './domains/flash-sale/rules'
export type { FlashSaleService } from './domains/flash-sale/flash-sale.service'
export type * from './domains/flash-sale/flash-sale.types'
export type { BatchGiftService } from './domains/batch-gift/batch-gift.service'
export type * from './domains/batch-gift/batch-gift.types'
export type { ListingService } from './domains/listing/listing.service'
export type * from './domains/listing/listing.types'
export type { ResourcesService } from './domains/resources/resources.service'
export type * from './domains/resources/resources.types'
export type { AnalyticsService } from './domains/analytics/analytics.service'
export type * from './domains/analytics/analytics.types'
export type { IncomeService } from './domains/income/income.service'
export type * from './domains/income/income.types'
export type { CommunityService } from './domains/community/community.service'
export type * from './domains/community/community.types'
export type { DeveloperService } from './domains/developer/developer.service'
export type * from './domains/developer/developer.types'
export type { EditorService } from './domains/editor/editor.service'
export type * from './domains/editor/editor.types'
export type { IncentiveService } from './domains/incentive/incentive.service'
export type * from './domains/incentive/incentive.types'
export type { CouponsService } from './domains/coupons/coupons.service'
export type * from './domains/coupons/coupons.types'
