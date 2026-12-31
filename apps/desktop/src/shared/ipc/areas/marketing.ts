/** marketing 模块的 IPC 契约：推广位、秒杀、批量赠送、折扣与评测活动，以及它们的协议。 */
import type {
  AgreementText,
  AuctionHistoryQuery,
  AuctionHistoryRow,
  BatchGiftCreated,
  BatchGiftDetail,
  BatchGiftOrder,
  BatchGiftOrderQuery,
  BillCreated,
  ContentSearch,
  DiscountGroupView,
  DiscountJoinInput,
  DiscountView,
  EligibilityResult,
  PromotionApplicationView,
  ReviewActivityItem,
  ReviewActivityView,
  ReviewJoinRequest,
  ReviewModuleView,
  UploadRef,
  FlashSaleApplication,
  FlashSaleCalendar,
  FlashSaleItemCheck,
  HotItemInput,
  InvoiceInput,
  MarketingContext,
  Page,
  PageRequest,
  PositionApplicationRow,
  PromotionApplicationInput,
  PromotionContentItem,
  PromotionMode,
  PromotionOverview,
  PromotionPlatform,
  PromotionReport,
  SubmitOutcome,
  UploadedImage
} from '../../dto/marketing'

export interface MarketingContract {
  'marketing:context': { request: null; response: MarketingContext }
  'agreements:get': { request: { type: string }; response: AgreementText }
  'agreements:answer': { request: { type: string; agree: boolean }; response: null }
  'promotion:overview': { request: null; response: PromotionOverview }
  'promotion:eligibility': {
    request: { target: PromotionPlatform | 'hot_item'; mode: PromotionMode }
    response: EligibilityResult
  }
  'promotion:search-content': { request: ContentSearch; response: Page<PromotionContentItem> }
  'promotion:upload-image': {
    request: { bytes: Uint8Array; fileName: string; width: number; height: number }
    response: UploadedImage
  }
  'promotion:submit': {
    request: { input: PromotionApplicationInput; confirmRepeat: boolean }
    response: SubmitOutcome
  }
  'promotion:update': { request: { id: string; input: PromotionApplicationInput }; response: null }
  'promotion:switch-to-auction': {
    request: { id: string; input: PromotionApplicationInput }
    response: null
  }
  'promotion:submit-hot-item': {
    request: { input: HotItemInput; confirmRepeat: boolean }
    response: SubmitOutcome
  }
  'promotion:update-hot-item': { request: { id: string; input: HotItemInput }; response: null }
  'promotion:position-applications': {
    request: PageRequest & { positionId: string; weekStart: number }
    response: Page<PositionApplicationRow>
  }
  'promotion:my-applications': {
    request: PageRequest & { platform: PromotionPlatform; mode: PromotionMode }
    response: Page<PromotionApplicationView>
  }
  /** 推广申请的往期模板：本平台的申请记录，每个作品只保留最近一次。 */
  'promotion:templates': {
    request: { platform: PromotionPlatform }
    response: PromotionApplicationView[]
  }
  'promotion:report': { request: { id: string }; response: PromotionReport }
  'promotion:auction-history': {
    request: PageRequest & { positionId: string; query: AuctionHistoryQuery }
    response: Page<AuctionHistoryRow>
  }
  'promotion:pay-deposit': { request: { amount: number }; response: BillCreated }
  'promotion:pay-auction': { request: { id: string }; response: BillCreated }
  'promotion:refund-deposit': { request: null; response: null }
  'promotion:apply-invoice': { request: { id: string; invoice: InvoiceInput }; response: null }
  'flash-sale:calendar': { request: null; response: FlashSaleCalendar }
  'flash-sale:find-item': { request: { itemId: string }; response: FlashSaleItemCheck }
  'flash-sale:apply': {
    request: { itemId: string; date: string; quantity: number }
    response: null
  }
  'flash-sale:history': { request: null; response: FlashSaleApplication[] }
  'batch-gift:orders': {
    request: PageRequest & { query: BatchGiftOrderQuery }
    response: Page<BatchGiftOrder>
  }
  'batch-gift:detail': { request: { id: string }; response: BatchGiftDetail }
  'batch-gift:save-template': { request: null; response: { path: string } }
  'batch-gift:export-detail': { request: { id: string }; response: { path: string } }
  'batch-gift:create': { request: null; response: BatchGiftCreated }
  'batch-gift:send-code': { request: { id: string }; response: null }
  'batch-gift:pay': { request: { id: string; code: string }; response: null }
  'batch-gift:remove': { request: { id: string }; response: null }
  'discount:current': { request: null; response: DiscountView }
  'discount:group': {
    request: { activityId: string; moduleId: string }
    response: DiscountGroupView
  }
  'discount:join': { request: DiscountJoinInput; response: null }
  'discount:cancel': { request: { activityId: string; itemId: string }; response: null }
  'review-activity:list': { request: PageRequest; response: Page<ReviewActivityItem> }
  'review-activity:detail': { request: { id: string }; response: ReviewActivityView }
  'review-activity:module': {
    request: { activityId: string; moduleId: string }
    response: ReviewModuleView
  }
  'review-activity:upload': { request: { kind: 'image' | 'video' }; response: UploadRef }
  'review-activity:upload-data': {
    request: { kind: 'image' | 'video'; bytes: Uint8Array; fileName: string }
    response: UploadRef
  }
  'review-activity:join': { request: ReviewJoinRequest; response: null }
}

export const MARKETING_CHANNELS = [
  'marketing:context',
  'agreements:get',
  'agreements:answer',
  'promotion:overview',
  'promotion:eligibility',
  'promotion:search-content',
  'promotion:upload-image',
  'promotion:submit',
  'promotion:update',
  'promotion:switch-to-auction',
  'promotion:submit-hot-item',
  'promotion:update-hot-item',
  'promotion:position-applications',
  'promotion:my-applications',
  'promotion:templates',
  'promotion:report',
  'promotion:auction-history',
  'promotion:pay-deposit',
  'promotion:pay-auction',
  'promotion:refund-deposit',
  'promotion:apply-invoice',
  'flash-sale:calendar',
  'flash-sale:find-item',
  'flash-sale:apply',
  'flash-sale:history',
  'batch-gift:orders',
  'batch-gift:detail',
  'batch-gift:save-template',
  'batch-gift:export-detail',
  'batch-gift:create',
  'batch-gift:send-code',
  'batch-gift:pay',
  'batch-gift:remove',
  'discount:current',
  'discount:group',
  'discount:join',
  'discount:cancel',
  'review-activity:list',
  'review-activity:detail',
  'review-activity:module',
  'review-activity:upload',
  'review-activity:upload-data',
  'review-activity:join'
] as const satisfies readonly (keyof MarketingContract)[]
