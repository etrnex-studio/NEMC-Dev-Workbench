import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { ReviewApproval } from '../../approval/approval'
import type { HttpMethod } from '../../endpoints/endpoint'
import {
  applyUrgent,
  changeItemStatus,
  deleteItem,
  itemPerfReviewPassApply,
  itemPerfServiceApply,
  postItemCopy,
  postItemPrice,
  postlobbyConfig,
  postPlayPlanByIds,
  postStorageKey,
  putExemptReview
} from '../../endpoints/endpoints.gen'
import { asRecord, readFlag, readNumber } from '../../mapping/read'
import type { Transport } from '../../transport/transport'
import { withApproval } from '../resources/review-approval'
import {
  applyReviewBody,
  exemptWeakOfflineBody,
  lobbyConfigBody,
  onlineRequest,
  PERF_SERVICE_PATHS,
  perfServiceBody,
  playPlanBody,
  priceBody,
  sortKeyBody
} from './listing-request.mapper'
import type {
  ListingReviewInput,
  LobbyConfig,
  OnlineInput,
  OnlineOutcome,
  PerfServiceInput,
  PlayPlanJoin,
  PriceChange,
  QueueCheck,
  SortKeyChange
} from './listing.types'

const CATEGORY = 'pe'

/** 改变审核与售卖状态的写操作；审核与删除请求必须附带外部签发的一次性审批凭证（platform-safety.md §1）。 */
export interface ListingStatusService {
  applyReview(
    id: string,
    input: ListingReviewInput,
    approval?: ReviewApproval
  ): Promise<Result<QueueCheck>>
  cancelReview(id: string, approval?: ReviewApproval): Promise<Result<null>>
  /** skipCheck 为免机审自测；机审自测可能要求先确认排队。 */
  selfTest(
    id: string,
    options: { skipCheck: boolean; confirmQueue: boolean },
    approval?: ReviewApproval
  ): Promise<Result<QueueCheck>>
  cancelSelfTest(id: string, approval?: ReviewApproval): Promise<Result<null>>
  urgent(id: string, reason: string, approval?: ReviewApproval): Promise<Result<null>>
  /** 上架、定时上架与确认弱下架共用 online 接口。 */
  online(id: string, input: OnlineInput, approval?: ReviewApproval): Promise<Result<OnlineOutcome>>
  cancelSchedule(id: string, approval?: ReviewApproval): Promise<Result<null>>
  exemptWeakOffline(
    id: string,
    input: { reason: string; syncPc: boolean },
    approval?: ReviewApproval
  ): Promise<Result<null>>
  remove(id: string, approval?: ReviewApproval): Promise<Result<null>>
  perfExempt(id: string, reason: string, approval?: ReviewApproval): Promise<Result<null>>
}

/** 不涉及审核状态的写操作。 */
export interface ListingManageService {
  /** 定价类型不可用时失败的 code 为 price_type_unavailable。 */
  copy(id: string): Promise<Result<null>>
  changePrice(id: string, change: PriceChange): Promise<Result<null>>
  perfService(id: string, input: PerfServiceInput): Promise<Result<null>>
  lobbyConfig(id: string, input: LobbyConfig): Promise<Result<null>>
  sortKey(id: string, change: SortKeyChange): Promise<Result<null>>
  joinPlayPlan(join: PlayPlanJoin): Promise<Result<null>>
}

const toNull = (result: Result<unknown>): Result<null> => (isOk(result) ? ok(null) : result)

function toQueueCheck(result: Result<unknown>): Result<QueueCheck> {
  if (!isOk(result)) return result
  const d = asRecord(result.value)
  return ok({
    needConfirm: readFlag(d['need_check_apply']),
    queueLength: readNumber(d['queue_length'])
  })
}

/** 保证金不足时平台返回 status "no enough deposit"，msg 为需要缴纳的金额。 */
function toOnlineOutcome(result: Result<unknown>): Result<OnlineOutcome> {
  if (isOk(result)) return ok({ depositRequired: null })
  if (result.kind === 'rejected' && result.code === 'no enough deposit')
    return ok({ depositRequired: readNumber(result.message) })
  return result
}

interface ReviewCall {
  readonly method: HttpMethod
  readonly path: string
  readonly body?: unknown
  readonly approval?: ReviewApproval
}

function reviewSender(transport: Transport) {
  return (call: ReviewCall): Promise<Result<unknown>> =>
    transport.request({
      method: call.method,
      path: call.path,
      body: call.body,
      ...withApproval(call.approval)
    })
}

type Send = ReturnType<typeof reviewSender>

const statusPath = (id: string, action: string): Pick<ReviewCall, 'method' | 'path'> => ({
  method: 'PUT',
  path: changeItemStatus.path(CATEGORY, id, action)
})

function reviewActions(send: Send) {
  return {
    applyReview: async (id: string, input: ListingReviewInput, approval?: ReviewApproval) =>
      toQueueCheck(
        await send({ ...statusPath(id, 'apply_review'), body: applyReviewBody(input), approval })
      ),
    cancelReview: async (id: string, approval?: ReviewApproval) =>
      toNull(await send({ ...statusPath(id, 'cancel_review'), body: {}, approval })),
    selfTest: async (
      id: string,
      options: { skipCheck: boolean; confirmQueue: boolean },
      approval?: ReviewApproval
    ) =>
      toQueueCheck(
        await send({
          ...statusPath(id, 'self-test-apply'),
          body: options.skipCheck
            ? { self_test_pass_check: true }
            : { self_test_pass_check: false, is_check_apply: options.confirmQueue },
          approval
        })
      ),
    cancelSelfTest: async (id: string, approval?: ReviewApproval) =>
      toNull(await send({ ...statusPath(id, 'cancel_self_test'), approval })),
    urgent: async (id: string, reason: string, approval?: ReviewApproval) =>
      toNull(
        await send({
          method: 'POST',
          path: applyUrgent.path(CATEGORY, id),
          body: { reason },
          approval
        })
      ),
    perfExempt: async (id: string, reason: string, approval?: ReviewApproval) =>
      toNull(
        await send({
          method: 'POST',
          path: itemPerfReviewPassApply.path(),
          body: { category: CATEGORY, item_id: id, reason },
          approval
        })
      )
  }
}

function saleActions(send: Send) {
  return {
    online: async (id: string, input: OnlineInput, approval?: ReviewApproval) => {
      const { action, body } = onlineRequest(input)
      return toOnlineOutcome(await send({ ...statusPath(id, action), body, approval }))
    },
    cancelSchedule: async (id: string, approval?: ReviewApproval) =>
      toNull(
        await send({
          ...statusPath(id, 'appoint_online'),
          body: { appoint_online_time: null },
          approval
        })
      ),
    exemptWeakOffline: async (
      id: string,
      input: { reason: string; syncPc: boolean },
      approval?: ReviewApproval
    ) =>
      toNull(
        await send({
          method: 'PUT',
          path: putExemptReview.path(id, CATEGORY),
          body: exemptWeakOfflineBody(input.reason, input.syncPc),
          approval
        })
      ),
    remove: async (id: string, approval?: ReviewApproval) =>
      toNull(await send({ method: 'DELETE', path: deleteItem.path(CATEGORY, id), approval }))
  }
}

export function createListingStatusService(transport: Transport): ListingStatusService {
  const send = reviewSender(transport)
  return { ...reviewActions(send), ...saleActions(send) }
}

function copyResult(result: Result<unknown>): Result<null> {
  if (result.kind === 'rejected' && result.message.includes('定价类型'))
    return fail('rejected', result.message, { code: 'price_type_unavailable' })
  return toNull(result)
}

export function createListingManageService(transport: Transport): ListingManageService {
  const post = (path: string, body?: unknown) => transport.request({ method: 'POST', path, body })
  return {
    copy: async (id) => copyResult(await post(postItemCopy.path(CATEGORY), { item_id: id })),
    changePrice: async (id, change) =>
      toNull(await post(postItemPrice.path(CATEGORY, id), priceBody(change))),
    perfService: async (id, input) =>
      toNull(
        await post(
          itemPerfServiceApply.path(PERF_SERVICE_PATHS[input.action], id),
          perfServiceBody(input, Date.now())
        )
      ),
    lobbyConfig: async (id, input) =>
      toNull(await post(postlobbyConfig.path(id), lobbyConfigBody(input))),
    sortKey: async (id, change) =>
      toNull(
        await post(postStorageKey.path(id, change.add ? 'add' : 'remove'), sortKeyBody(change))
      ),
    joinPlayPlan: async (join) => toNull(await post(postPlayPlanByIds.path(), playPlanBody(join)))
  }
}
