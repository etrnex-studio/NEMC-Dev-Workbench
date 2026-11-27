import { isOk, type Result } from '@workbench/shared'
import type { ReviewApproval } from '../../../approval/approval'
import {
  changeCombineStatus,
  createCombine,
  getCategory,
  getCombineDetail,
  getCombineList,
  getComboFeedback,
  getTableList,
  putComboExemptReview,
  putCombineToUnion,
  putOwnerUnion,
  putPartnerUnion,
  putRefreshUnionToken,
  updateCombine
} from '../../../endpoints/endpoints.gen'
import { asRecord, readFlag, readNumber, readString, type Page } from '../../../mapping/read'
import type { Transport } from '../../../transport/transport'
import type { ResourceReviewOutcome } from '../common.types'
import { platformTime, withArrayQuery } from '../context.mapper'
import { mapResult, toNull, withApproval } from '../review-approval'
import {
  COMBO_SORT,
  toComboBody,
  toComboDetail,
  toComboPage,
  toCoreModInfo,
  toPeItemPage,
  toShareLink
} from './combo.mapper'
import type {
  ComboAction,
  ComboDetail,
  ComboInput,
  ComboListQuery,
  ComboOwnerAction,
  ComboRow,
  ComboShareLink,
  ComboCoreInfo,
  ComboPeItem,
  ComboPeItemQuery
} from './combo.types'

interface ComboActionRequest {
  readonly id: string
  readonly action: ComboAction
  /** 申请加急的原因。 */
  readonly reason?: string
  /** 定时上架时间（毫秒）；null 表示取消定时。 */
  readonly appointAt?: number | null
}

interface ComboPartnerChange {
  readonly token: string
  readonly add?: readonly string[]
  readonly remove?: readonly string[]
}

export interface ComboService {
  list(query: ComboListQuery): Promise<Result<Page<ComboRow>>>
  /** 合作整合包的参与者带邀请令牌读取。 */
  detail(id: string, inviteToken?: string): Promise<Result<ComboDetail>>
  feedback(id: string): Promise<Result<string>>
  peItems(query: ComboPeItemQuery): Promise<Result<Page<ComboPeItem>>>
  coreModInfo(itemId: string): Promise<Result<ComboCoreInfo>>
  create(input: ComboInput): Promise<Result<{ id: string }>>
  /** 先读取详情作为请求体的底，再覆盖表单字段（与网页端一致）。 */
  update(id: string, input: ComboInput): Promise<Result<null>>
  applyReview(
    id: string,
    request: { text: string; confirmQueue: boolean },
    approval?: ReviewApproval
  ): Promise<Result<ResourceReviewOutcome>>
  act(request: ComboActionRequest, approval?: ReviewApproval): Promise<Result<null>>
  exemptWeakOffline(id: string, reason: string, approval?: ReviewApproval): Promise<Result<null>>
  /** 转为合作整合包，不可逆。 */
  toUnion(id: string): Promise<Result<ComboShareLink>>
  ownerUnion(id: string, action: ComboOwnerAction): Promise<Result<null>>
  confirmUnion(id: string, token: string): Promise<Result<null>>
  /** 参与者增删自己的资源，立即生效。 */
  partnerItems(id: string, change: ComboPartnerChange): Promise<Result<null>>
  refreshShareLink(id: string): Promise<Result<ComboShareLink>>
}

type Query = Record<string, string | number | undefined>

function listPath(statuses: readonly string[]): string {
  const filtered = statuses.includes('all') ? [] : statuses
  return withArrayQuery(getCombineList.path(), 'status', filtered)
}

function actionBody(request: ComboActionRequest): Record<string, unknown> {
  if (request.action === 'urgent') return { reason: request.reason ?? '' }
  if (request.action === 'appoint_online') {
    const at = request.appointAt ?? null
    return { appoint_online_time: at === null ? null : platformTime(at) }
  }
  return {}
}

function partnerBody(change: ComboPartnerChange): Record<string, unknown> {
  return change.add
    ? { token: change.token, add_item_ids: change.add }
    : { token: change.token, del_item_ids: change.remove ?? [] }
}

type Reads = Pick<ComboService, 'list' | 'detail' | 'feedback' | 'peItems' | 'coreModInfo'>

function createReads(transport: Transport): Reads {
  const get = (path: string, query?: Query) => transport.request({ method: 'GET', path, query })
  return {
    list: async (q) => {
      const query = {
        fuzzy_key: q.keyword || undefined,
        start: q.start,
        span: q.span,
        sort: q.sort ? COMBO_SORT[q.sort.key] : undefined,
        order: q.sort?.order
      }
      return mapResult(await get(listPath(q.statuses), query), toComboPage)
    },
    detail: async (id, token) =>
      mapResult(await get(getCombineDetail.path(id), { token: token || undefined }), (data) =>
        toComboDetail(id, data)
      ),
    feedback: async (id) =>
      mapResult(await get(getComboFeedback.path(id)), (d) => readString(asRecord(d)['feedback'])),
    peItems: async (q) => {
      const types = q.types.map(String)
      const path = withArrayQuery(getTableList.path('pe'), 'pri_type', types)
      const query = { fuzzy_key: q.keyword || undefined, start: q.start, span: q.span }
      return mapResult(await get(path, query), toPeItemPage)
    },
    coreModInfo: async (itemId) =>
      mapResult(await get(getCategory.path('pe', itemId)), toCoreModInfo)
  }
}

type UnionWrites = Pick<
  ComboService,
  'toUnion' | 'ownerUnion' | 'confirmUnion' | 'partnerItems' | 'refreshShareLink'
>

// 这几个端点网页端实际用 POST
function createUnionWrites(transport: Transport): UnionWrites {
  const post = (path: string, body: unknown = {}) =>
    transport.request({ method: 'POST', path, body })
  return {
    toUnion: async (id) => mapResult(await post(putCombineToUnion.path(id)), toShareLink),
    ownerUnion: async (id, action) => toNull(await post(putOwnerUnion.path(action, id))),
    confirmUnion: async (id, token) =>
      toNull(await post(putPartnerUnion.path('confirm', id), { token })),
    partnerItems: async (id, change) =>
      toNull(await post(putPartnerUnion.path('opritem', id), partnerBody(change))),
    refreshShareLink: async (id) =>
      mapResult(await post(putRefreshUnionToken.path(id)), toShareLink)
  }
}

type Writes = Omit<ComboService, keyof Reads | keyof UnionWrites>

function createWrites(transport: Transport): Writes {
  return {
    create: async (input) => {
      const body = toComboBody(input, {})
      const result = await transport.request({ method: 'POST', path: createCombine.path(), body })
      return mapResult(result, (d) => ({ id: readString(asRecord(d)['item_id']) }))
    },
    update: async (id, input) => {
      const detail = await transport.request({ method: 'GET', path: getCombineDetail.path(id) })
      if (!isOk(detail)) return detail
      const body = toComboBody(input, detail.value)
      return toNull(await transport.request({ method: 'PUT', path: updateCombine.path(id), body }))
    },
    applyReview: async (id, request, approval) => {
      const result = await transport.request({
        method: 'PUT',
        path: changeCombineStatus.path(id, 'apply_review'),
        body: { apply_review_text: request.text, is_check_apply: request.confirmQueue },
        ...withApproval(approval)
      })
      return mapResult(result, (d) => {
        const r = asRecord(d)
        return {
          needConfirm: readFlag(r['need_check_apply']),
          queueLength: readNumber(r['queue_length'])
        }
      })
    },
    act: async (request, approval) =>
      toNull(
        await transport.request({
          method: 'PUT',
          path: changeCombineStatus.path(request.id, request.action),
          body: actionBody(request),
          ...withApproval(approval)
        })
      ),
    exemptWeakOffline: async (id, reason, approval) =>
      toNull(
        await transport.request({
          method: 'PUT',
          path: putComboExemptReview.path(id),
          body: { type: 'weak_offline', weak_offline_reason: reason },
          ...withApproval(approval)
        })
      )
  }
}

export function createComboService(transport: Transport): ComboService {
  return { ...createReads(transport), ...createUnionWrites(transport), ...createWrites(transport) }
}
