import type {
  AuctionHistoryQuery,
  ContentSearch,
  HotItemInput,
  InvoiceInput,
  PromotionApplicationInput,
  PromotionMode,
  PromotionPlatform
} from '../../../../../shared/dto/marketing'
import { NO_CATEGORY } from '../../../../../shared/editor-package'
import { invoke } from '../../../ipc/invoke'

/** 推广位相关的 IPC 调用；组件只通过这里访问主进程。 */
export const promotionApi = {
  overview: () => invoke('promotion:overview', null),
  eligibility: (target: PromotionPlatform | 'hot_item', mode: PromotionMode) =>
    invoke('promotion:eligibility', { target, mode }),
  searchContent: (query: ContentSearch) => invoke('promotion:search-content', query),
  uploadImage: (image: { bytes: Uint8Array; fileName: string; width: number; height: number }) =>
    invoke('promotion:upload-image', image),
  /** 富文本插图：经系统对话框选择后上传（与活动报名同一个上传通道），返回可预览的地址。 */
  uploadRichImage: () => invoke('review-activity:upload', { kind: 'image' }),
  uploadRichImageData: (input: { bytes: Uint8Array; fileName: string }) =>
    invoke('editor:upload-file-data', { kind: 'rich', ...NO_CATEGORY, ...input }),
  submit: (input: PromotionApplicationInput, confirmRepeat: boolean) =>
    invoke('promotion:submit', { input, confirmRepeat }),
  update: (id: string, input: PromotionApplicationInput) =>
    invoke('promotion:update', { id, input }),
  switchToAuction: (id: string, input: PromotionApplicationInput) =>
    invoke('promotion:switch-to-auction', { id, input }),
  submitHotItem: (input: HotItemInput, confirmRepeat: boolean) =>
    invoke('promotion:submit-hot-item', { input, confirmRepeat }),
  updateHotItem: (id: string, input: HotItemInput) =>
    invoke('promotion:update-hot-item', { id, input }),
  positionApplications: (positionId: string, weekStart: number, start: number) =>
    invoke('promotion:position-applications', { positionId, weekStart, start, span: 10 }),
  myApplications: (platform: PromotionPlatform, mode: PromotionMode, start: number) =>
    invoke('promotion:my-applications', { platform, mode, start, span: 10 }),
  templates: (platform: PromotionPlatform) => invoke('promotion:templates', { platform }),
  report: (id: string) => invoke('promotion:report', { id }),
  auctionHistory: (positionId: string, query: AuctionHistoryQuery, start: number) =>
    invoke('promotion:auction-history', { positionId, query, start, span: 10 }),
  payDeposit: (amount: number) => invoke('promotion:pay-deposit', { amount }),
  payAuction: (id: string) => invoke('promotion:pay-auction', { id }),
  refundDeposit: () => invoke('promotion:refund-deposit', null),
  applyInvoice: (id: string, invoice: InvoiceInput) =>
    invoke('promotion:apply-invoice', { id, invoice }),
  agreement: () => invoke('agreements:get', { type: 'promotion_banner' }),
  answerAgreement: (agree: boolean) =>
    invoke('agreements:answer', { type: 'promotion_banner', agree }),
  openExternal: (url: string) => invoke('app:open-external', { url })
}
