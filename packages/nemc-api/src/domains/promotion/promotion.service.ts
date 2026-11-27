import { mapOk, type Result } from '@workbench/shared'
import {
  getApplyContent,
  getCommonConfig,
  getAuctionHistoryData,
  getDataReport,
  getMyApplyList,
  getPositon,
  getSwitch,
  getUserInfo,
  payAuction,
  postApplyInvoice,
  postApplyToAuction,
  postAuctionDeposit,
  postDepositCreate,
  postHotItemApply,
  promotionCanApply,
  promotionCanAuction,
  promotionPositionApply,
  promotionPositionDetail,
  refundDeposit,
  updateApplyRecord,
  updateHotItemApply
} from '../../endpoints/endpoints.gen'
import {
  asRecord,
  readFlag,
  readNumber,
  readString,
  type Page,
  type PageQuery
} from '../../mapping/read'
import type { Transport } from '../../transport/transport'
import {
  toApplicationBody,
  toApplicationsPage,
  toContentPage,
  toEligibility,
  toHistoryPage,
  toHotItemBody,
  toInvoiceBody,
  toPositionDetailPage,
  toPositions,
  toPositionTexts,
  toReport,
  toSwitches
} from './promotion.mapper'
import type {
  AuctionHistoryQuery,
  AuctionHistoryRow,
  BillCreated,
  DepositInfo,
  HotItemInput,
  InvoiceInput,
  PositionApplicationRow,
  PromotionApplication,
  PromotionApplicationInput,
  PromotionContentCategory,
  PromotionContentItem,
  PromotionMode,
  PromotionPlatform,
  PromotionPositionInfo,
  PromotionReport,
  PromotionSwitches,
  EligibilityResult,
  PositionText
} from './promotion.types'

/** 平台在本周期已有申请时不创建，返回 repeatWarning；用户确认后以 confirmRepeat=true 重新提交。 */
export interface SubmitOutcome {
  readonly repeatWarning: boolean
}

export interface PromotionService {
  switches(): Promise<Result<PromotionSwitches>>
  positions(): Promise<Result<PromotionPositionInfo[]>>
  /** target 为 hot_item 时查询近期推荐的申请资格。 */
  eligibility(
    target: PromotionPlatform | 'hot_item',
    mode: PromotionMode
  ): Promise<Result<EligibilityResult>>
  /** 各位置的申请说明与保证金说明，键为 position_id。 */
  positionTexts(): Promise<Result<Record<string, PositionText>>>
  deposit(): Promise<Result<DepositInfo>>
  searchContent(
    category: PromotionContentCategory,
    query: PageQuery & { keyword: string; specialPromotion: boolean }
  ): Promise<Result<Page<PromotionContentItem>>>
  submit(input: PromotionApplicationInput, confirmRepeat: boolean): Promise<Result<SubmitOutcome>>
  update(applicationId: string, input: PromotionApplicationInput): Promise<Result<null>>
  /** 替补队列中的申请转为竞拍，只有一次机会。 */
  switchToAuction(applicationId: string, input: PromotionApplicationInput): Promise<Result<null>>
  submitHotItem(input: HotItemInput, confirmRepeat: boolean): Promise<Result<SubmitOutcome>>
  updateHotItem(applicationId: string, input: HotItemInput): Promise<Result<null>>
  positionApplications(
    positionId: string,
    weekStart: number,
    page: PageQuery
  ): Promise<Result<Page<PositionApplicationRow>>>
  myApplications(
    platform: PromotionPlatform,
    mode: PromotionMode,
    page: PageQuery
  ): Promise<Result<Page<PromotionApplication>>>
  report(applicationId: string): Promise<Result<PromotionReport>>
  auctionHistory(
    positionId: string,
    query: AuctionHistoryQuery,
    page: PageQuery
  ): Promise<Result<Page<AuctionHistoryRow>>>
  payDeposit(amount: number): Promise<Result<BillCreated>>
  createDepositOrder(amount: number, kind: string): Promise<Result<BillCreated>>
  payAuction(applicationId: string): Promise<Result<BillCreated>>
  refundDeposit(): Promise<Result<null>>
  applyInvoice(applicationId: string, input: InvoiceInput): Promise<Result<null>>
}

export interface PromotionServiceOptions {
  /** 本地时区相对 UTC 的小时差（与 Date#getTimezoneOffset 同号），平台用它解释 start_time。 */
  timezoneOffsetHours?: () => number
}

const map = <T, U>(result: Result<T>, fn: (value: T) => U): Result<U> => mapOk(result, (v) => fn(v))

const toNull = (result: Result<unknown>): Result<null> => map(result, () => null)

const toBill = (result: Result<unknown>): Result<BillCreated> =>
  map(result, (data) => ({ billId: readString(asRecord(data)['bill_id']) }))

const toSubmitOutcome = (result: Result<unknown>): Result<SubmitOutcome> =>
  map(result, (data) => ({ repeatWarning: readFlag(asRecord(data)['repeat_application']) }))

function historyParams(query: AuctionHistoryQuery, page: PageQuery) {
  const month = query.fromMonth && query.toMonth ? `${query.fromMonth},${query.toMonth}` : undefined
  return { ...page, month, min_bid: query.minBid, max_bid: query.maxBid }
}

type Reads = Pick<
  PromotionService,
  | 'switches'
  | 'positions'
  | 'eligibility'
  | 'positionTexts'
  | 'deposit'
  | 'searchContent'
  | 'positionApplications'
  | 'myApplications'
  | 'report'
  | 'auctionHistory'
>
type Writes = Omit<PromotionService, keyof Reads>
type Query = Record<string, string | number | boolean | undefined>

function createReads(transport: Transport): Reads {
  const get = (path: string, query?: Query) => transport.request({ method: 'GET', path, query })
  return {
    switches: async () => map(await get(getSwitch.path()), toSwitches),
    positions: async () => map(await get(getPositon.path(), { start: 0, span: 999 }), toPositions),
    eligibility: async (target, mode) => {
      const endpoint = mode === 'apply' ? promotionCanApply : promotionCanAuction
      return map(await get(endpoint.path(target)), toEligibility)
    },
    positionTexts: async () =>
      map(await get(getCommonConfig.path('promotion_banner_positions_text')), (data) =>
        toPositionTexts(asRecord(asRecord(data)['setting']))
      ),
    deposit: async () =>
      map(await get(getUserInfo.path()), (data) => {
        const user = asRecord(data)
        const info = asRecord(user['promotion_banner_user_info'])
        return {
          amount: readNumber(info['deposit']),
          refundable: readFlag(info['refund_deposit_vaild']),
          agreementRequired: readFlag(asRecord(user['agreement'])['promotion_banner'])
        }
      }),
    searchContent: async (category, q) => {
      const query = {
        start: q.start,
        span: q.span,
        item_name: q.keyword,
        scene: 'promotion_banner'
      }
      const result = await get(getApplyContent.path(category), {
        ...query,
        special_promotion: q.specialPromotion
      })
      return map(result, (data) => toContentPage(data, category))
    },
    positionApplications: async (positionId, weekStart, page) => {
      const query = { position_id: positionId, start_time: Math.floor(weekStart / 1000), ...page }
      return map(await get(promotionPositionDetail.path(), query), toPositionDetailPage)
    },
    myApplications: async (platform, mode, page) =>
      map(await get(getMyApplyList.path(), { platform, type: mode, ...page }), toApplicationsPage),
    report: async (id) => map(await get(getDataReport.path(id)), toReport),
    auctionHistory: async (positionId, query, page) =>
      map(
        await get(getAuctionHistoryData.path(positionId), historyParams(query, page)),
        toHistoryPage
      )
  }
}

function createWrites(transport: Transport, tz: () => number): Writes {
  const send = (method: 'POST' | 'PUT', path: string, body: unknown = {}) =>
    transport.request({ method, path, body })
  const body = (input: PromotionApplicationInput) => toApplicationBody(input, tz())
  return {
    submit: async (input, confirmRepeat) =>
      toSubmitOutcome(
        await send('POST', promotionPositionApply.path(), {
          ...body(input),
          is_check: confirmRepeat
        })
      ),
    update: async (id, input) => toNull(await send('PUT', updateApplyRecord.path(id), body(input))),
    switchToAuction: async (id, input) =>
      toNull(await send('POST', postApplyToAuction.path(id), body(input))),
    submitHotItem: async (input, confirmRepeat) => {
      const payload = { ...toHotItemBody(input, tz()), is_check: confirmRepeat }
      return toSubmitOutcome(await send('POST', postHotItemApply.path(), payload))
    },
    updateHotItem: async (id, input) =>
      toNull(await send('PUT', updateHotItemApply.path(id), toHotItemBody(input, tz()))),
    payDeposit: async (amount) =>
      toBill(await send('POST', postAuctionDeposit.path(), { money: amount })),
    createDepositOrder: async (amount, kind) =>
      toBill(await send('POST', postDepositCreate.path(), { money: amount, type: kind })),
    payAuction: async (id) => toBill(await send('POST', payAuction.path(), { application_id: id })),
    refundDeposit: async () => toNull(await send('POST', refundDeposit.path())),
    applyInvoice: async (id, input) =>
      toNull(await send('POST', postApplyInvoice.path(), toInvoiceBody(id, input)))
  }
}

export function createPromotionService(
  transport: Transport,
  options: PromotionServiceOptions = {}
): PromotionService {
  const tz = options.timezoneOffsetHours ?? (() => new Date().getTimezoneOffset() / 60)
  return { ...createReads(transport), ...createWrites(transport, tz) }
}
