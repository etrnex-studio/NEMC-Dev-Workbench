import type {
  ListingCountsRequest,
  ListingQuery,
  ListingReviewInput,
  LobbyConfig,
  OnlineInput,
  PerfServiceInput,
  PlayPlanJoin,
  PriceChange,
  SortKeyChange
} from '../../../../shared/dto/listing'
import { invoke } from '../../ipc/invoke'

/** 上架管理的 IPC 调用；组件只通过这里访问主进程。 */
export const listingApi = {
  context: () => invoke('listing:context', null),
  list: (query: ListingQuery) => invoke('listing:list', query),
  counts: (request: ListingCountsRequest) => invoke('listing:counts', request),
  briefs: (ids: string[]) => invoke('listing:briefs', { ids }),
  rows: (ids: string[]) => invoke('listing:rows', { ids }),
  detail: (id: string) => invoke('listing:detail', { id }),
  feedback: (id: string) => invoke('listing:feedback', { id }),
  maintainItems: () => invoke('listing:maintain-items', null),
  priceInfo: (id: string) => invoke('listing:price-info', { id }),
  candidates: (keyword: string, start: number, span: number) =>
    invoke('listing:play-plan-candidates', { keyword, start, span }),
  agreement: () => invoke('listing:play-plan-agreement', null),
  applyReview: (id: string, input: ListingReviewInput) =>
    invoke('listing:apply-review', { id, input }),
  cancelReview: (id: string) => invoke('listing:cancel-review', { id }),
  selfTest: (id: string, skipCheck: boolean, confirmQueue: boolean) =>
    invoke('listing:self-test', { id, skipCheck, confirmQueue }),
  cancelSelfTest: (id: string) => invoke('listing:cancel-self-test', { id }),
  urgent: (id: string, reason: string) => invoke('listing:urgent', { id, reason }),
  online: (id: string, input: OnlineInput) => invoke('listing:online', { id, input }),
  cancelSchedule: (id: string) => invoke('listing:cancel-schedule', { id }),
  exemptWeakOffline: (id: string, reason: string, syncPc: boolean) =>
    invoke('listing:exempt-weak-offline', { id, reason, syncPc }),
  remove: (id: string) => invoke('listing:delete', { id }),
  copy: (id: string) => invoke('listing:copy', { id }),
  changePrice: (id: string, change: PriceChange) => invoke('listing:change-price', { id, change }),
  perfExempt: (id: string, reason: string) => invoke('listing:perf-exempt', { id, reason }),
  perfService: (id: string, input: PerfServiceInput) =>
    invoke('listing:perf-service', { id, input }),
  pickAttachment: () => invoke('listing:pick-attachment', null),
  lobbyConfig: (id: string, config: LobbyConfig) => invoke('listing:lobby-config', { id, config }),
  sortKey: (id: string, change: SortKeyChange) => invoke('listing:sort-key', { id, change }),
  joinPlayPlan: (join: PlayPlanJoin) => invoke('listing:join-play-plan', join),
  createDeposit: (amount: number) => invoke('listing:create-deposit', { amount }),
  openExternal: (url: string) => invoke('app:open-external', { url }),
  /** 上架与资源管理三级标签的显示条件。 */
  tabs: () => invoke('listing-shell:tabs', null),
  /** 平台组件关联的本地项目。 */
  projectLinks: () => invoke('projects:links', null),
  openProjectFolder: (id: string) => invoke('projects:open-folder', { id })
}
