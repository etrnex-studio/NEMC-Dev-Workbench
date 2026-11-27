import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { ApprovalRegistry } from '../../approval/approval'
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

/** 改变审核与售卖状态的写操作；审核类请求逐次签发审批凭证（platform-safety.md §1）。 */
export interface ListingStatusService {
  applyReview(id: string, input: ListingReviewInput): Promise<Result<QueueCheck>>
  cancelReview(id: string): Promise<Result<null>>
  /** skipCheck 为免机审自测；机审自测可能要求先确认排队。 */
  selfTest(
    id: string,
    options: { skipCheck: boolean; confirmQueue: boolean }
  ): Promise<Result<QueueCheck>>
  cancelSelfTest(id: string): Promise<Result<null>>
  urgent(id: string, reason: string): Promise<Result<null>>
  /** 上架、定时上架与确认弱下架共用 online 接口。 */
  online(id: string, input: OnlineInput): Promise<Result<OnlineOutcome>>
  cancelSchedule(id: string): Promise<Result<null>>
  exemptWeakOffline(id: string, reason: string, syncPc: boolean): Promise<Result<null>>
  remove(id: string): Promise<Result<null>>
  perfExempt(id: string, reason: string): Promise<Result<null>>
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
  readonly id: string
  readonly action: string
  readonly path: string
  readonly body?: unknown
}

function reviewSender(transport: Transport, approvals: ApprovalRegistry | undefined) {
  return async (call: ReviewCall): Promise<Result<unknown>> => {
    if (!approvals) return fail('invalid', '审核类操作缺少有效的审批凭证，请求未发出')
    const target = { channel: CATEGORY, itemId: call.id, action: call.action }
    return transport.request({
      method: call.method,
      path: call.path,
      body: call.body,
      approval: { token: approvals.issue(target), target }
    })
  }
}

type Send = ReturnType<typeof reviewSender>

const statusPath = (id: string, action: string): ReviewCall => ({
  method: 'PUT',
  id,
  action,
  path: changeItemStatus.path(CATEGORY, id, action)
})

function reviewActions(send: Send) {
  const status = (id: string, action: string, body?: unknown) =>
    send({ ...statusPath(id, action), body })
  return {
    applyReview: async (id: string, input: ListingReviewInput) =>
      toQueueCheck(await status(id, 'apply_review', applyReviewBody(input))),
    cancelReview: async (id: string) => toNull(await status(id, 'cancel_review', {})),
    selfTest: async (id: string, options: { skipCheck: boolean; confirmQueue: boolean }) =>
      toQueueCheck(
        await status(
          id,
          'self-test-apply',
          options.skipCheck
            ? { self_test_pass_check: true }
            : { self_test_pass_check: false, is_check_apply: options.confirmQueue }
        )
      ),
    cancelSelfTest: async (id: string) => toNull(await status(id, 'cancel_self_test')),
    urgent: async (id: string, reason: string) =>
      toNull(
        await send({
          method: 'POST',
          id,
          action: 'urgent-admin',
          path: applyUrgent.path(CATEGORY, id),
          body: { reason }
        })
      ),
    perfExempt: async (id: string, reason: string) =>
      toNull(
        await send({
          method: 'POST',
          id,
          action: 'apply-exempt-perf-review',
          path: itemPerfReviewPassApply.path(),
          body: { category: CATEGORY, item_id: id, reason }
        })
      )
  }
}

function saleActions(send: Send) {
  return {
    online: async (id: string, input: OnlineInput) => {
      const { action, body } = onlineRequest(input)
      return toOnlineOutcome(await send({ ...statusPath(id, action), body }))
    },
    cancelSchedule: async (id: string) =>
      toNull(
        await send({ ...statusPath(id, 'appoint_online'), body: { appoint_online_time: null } })
      ),
    exemptWeakOffline: async (id: string, reason: string, syncPc: boolean) =>
      toNull(
        await send({
          method: 'PUT',
          id,
          action: 'exempt_review',
          path: putExemptReview.path(id, CATEGORY),
          body: exemptWeakOfflineBody(reason, syncPc)
        })
      ),
    remove: async (id: string) =>
      toNull(
        await send({ method: 'DELETE', id, action: 'delete', path: deleteItem.path(CATEGORY, id) })
      )
  }
}

export function createListingStatusService(
  transport: Transport,
  approvals?: ApprovalRegistry
): ListingStatusService {
  const send = reviewSender(transport, approvals)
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
