/** 手机版组件上架管理的 IPC 契约与通道白名单。 */
import type {
  AgreementView,
  BillCreated,
  FeedbackView,
  ItemBrief,
  ListingContextView,
  ListingCounts,
  ListingCountsRequest,
  ListingDetailView,
  ListingPage,
  ListingRowView,
  ListingQuery,
  ListingReviewInput,
  LobbyConfig,
  MaintainItem,
  OnlineInput,
  OnlineOutcome,
  Page,
  PerfServiceInput,
  PlayPlanCandidate,
  PlayPlanJoin,
  PriceAdjustView,
  PriceChange,
  QueueCheck,
  SortKeyChange,
  UploadedAttachment
} from '../../dto/listing'

type ById<T = object> = { request: { id: string } & T; response: null }

export interface ListingContract {
  'listing:context': { request: null; response: ListingContextView }
  'listing:list': { request: ListingQuery; response: ListingPage }
  'listing:counts': { request: ListingCountsRequest; response: ListingCounts }
  'listing:briefs': { request: { ids: string[] }; response: ItemBrief[] }
  /** 指定组件在上架列表中的行（按 ID 搜索）；找不到的组件不返回。 */
  'listing:rows': { request: { ids: string[] }; response: ListingRowView[] }
  'listing:detail': { request: { id: string }; response: ListingDetailView }
  'listing:feedback': { request: { id: string }; response: FeedbackView }
  'listing:maintain-items': { request: null; response: MaintainItem[] }
  'listing:price-info': { request: { id: string }; response: PriceAdjustView }
  'listing:play-plan-candidates': {
    request: { keyword: string; start: number; span: number }
    response: Page<PlayPlanCandidate>
  }
  'listing:play-plan-agreement': { request: null; response: AgreementView }
  'listing:apply-review': {
    request: { id: string; input: ListingReviewInput }
    response: QueueCheck
  }
  'listing:cancel-review': ById
  'listing:self-test': {
    request: { id: string; skipCheck: boolean; confirmQueue: boolean }
    response: QueueCheck
  }
  'listing:cancel-self-test': ById
  'listing:urgent': ById<{ reason: string }>
  'listing:online': { request: { id: string; input: OnlineInput }; response: OnlineOutcome }
  'listing:cancel-schedule': ById
  'listing:exempt-weak-offline': ById<{ reason: string; syncPc: boolean }>
  'listing:delete': ById
  'listing:copy': ById
  'listing:change-price': ById<{ change: PriceChange }>
  'listing:perf-exempt': ById<{ reason: string }>
  'listing:perf-service': ById<{ input: PerfServiceInput }>
  'listing:pick-attachment': { request: null; response: UploadedAttachment }
  'listing:lobby-config': ById<{ config: LobbyConfig }>
  'listing:sort-key': ById<{ change: SortKeyChange }>
  'listing:join-play-plan': { request: PlayPlanJoin; response: null }
  'listing:create-deposit': { request: { amount: number }; response: BillCreated }
}

export const LISTING_CHANNELS = [
  'listing:context',
  'listing:list',
  'listing:counts',
  'listing:briefs',
  'listing:rows',
  'listing:detail',
  'listing:feedback',
  'listing:maintain-items',
  'listing:price-info',
  'listing:play-plan-candidates',
  'listing:play-plan-agreement',
  'listing:apply-review',
  'listing:cancel-review',
  'listing:self-test',
  'listing:cancel-self-test',
  'listing:urgent',
  'listing:online',
  'listing:cancel-schedule',
  'listing:exempt-weak-offline',
  'listing:delete',
  'listing:copy',
  'listing:change-price',
  'listing:perf-exempt',
  'listing:perf-service',
  'listing:pick-attachment',
  'listing:lobby-config',
  'listing:sort-key',
  'listing:join-play-plan',
  'listing:create-deposit'
] as const satisfies readonly (keyof ListingContract)[]
