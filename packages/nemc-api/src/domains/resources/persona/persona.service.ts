import { ok, type Result } from '@workbench/shared'
import type { ReviewApproval } from '../../../approval/approval'
import {
  changeSuitStatus,
  deleteItem,
  getPersonaList,
  getPersonaSuit,
  postCandidates,
  postPersonaSuit,
  searchSuitSubs
} from '../../../endpoints/endpoints.gen'
import { asRecord, readString, type Page } from '../../../mapping/read'
import type { Transport } from '../../../transport/transport'
import { platformTime } from '../context.mapper'
import { mapResult, toNull, withApproval } from '../review-approval'
import {
  PERSONA_SORT,
  toParts,
  toPersonaBody,
  toPersonaDetail,
  toPersonaPage
} from './persona.mapper'
import type {
  PersonaAction,
  PersonaDetail,
  PersonaInput,
  PersonaListQuery,
  PersonaPart,
  PersonaRow,
  PersonaSaved
} from './persona.types'

interface PersonaActionRequest {
  readonly id: string
  readonly action: PersonaAction
  /** 定时上架时间（毫秒）；null 表示取消定时。 */
  readonly appointAt?: number | null
}

export interface PersonaService {
  list(query: PersonaListQuery): Promise<Result<Page<PersonaRow>>>
  detail(id: string): Promise<Result<PersonaDetail>>
  /** 按资源 ID 取子部件的名称与二级类别。 */
  parts(ids: readonly string[]): Promise<Result<PersonaPart[]>>
  /** 子部件远程搜索。 */
  candidates(prefix: string, subTypeId: number): Promise<Result<PersonaPart[]>>
  /** id 为 null 时新建。 */
  save(id: string | null, input: PersonaInput): Promise<Result<PersonaSaved>>
  act(request: PersonaActionRequest, approval?: ReviewApproval): Promise<Result<null>>
  remove(id: string, approval?: ReviewApproval): Promise<Result<null>>
}

function actionBody(request: PersonaActionRequest): Record<string, unknown> | undefined {
  if (request.action === 'apply_review') return undefined
  // 网页端催审发的是 {params: {}}（axios 参数写法留下的请求体），照发
  if (request.action === 'remind') return { params: {} }
  if (request.action !== 'appoint_online') return {}
  const at = request.appointAt ?? null
  return { appoint_online_time: at === null ? null : platformTime(at) }
}

type Reads = Pick<PersonaService, 'list' | 'detail' | 'parts' | 'candidates'>

function createReads(transport: Transport): Reads {
  const post = (path: string, body: unknown) => transport.request({ method: 'POST', path, body })
  return {
    list: async (q) => {
      const query = {
        suit_id: q.id || undefined,
        suit_name: q.name || undefined,
        status: q.status || undefined,
        start: q.start,
        span: q.span,
        sort: q.sort ? PERSONA_SORT[q.sort.key] : undefined,
        order: q.sort?.order
      }
      const result = await transport.request({ method: 'GET', path: getPersonaList.path(), query })
      return mapResult(result, toPersonaPage)
    },
    detail: async (id) =>
      mapResult(await transport.request({ method: 'GET', path: getPersonaSuit.path(id) }), (d) =>
        toPersonaDetail(id, d)
      ),
    // 网页端用 POST 查询
    parts: async (ids) =>
      ids.length === 0
        ? ok([])
        : mapResult(await post(searchSuitSubs.path(), { item_ids: ids }), toParts),
    candidates: async (prefix, subTypeId) =>
      mapResult(await post(postCandidates.path(), { prefix, persona_stypeid: subTypeId }), (d) =>
        toParts(d).map((p) => ({ ...p, subTypeId }))
      )
  }
}

type Writes = Omit<PersonaService, keyof Reads>

function createWrites(transport: Transport): Writes {
  return {
    save: async (id, input) => {
      const result = await transport.request({
        method: 'POST',
        path: postPersonaSuit.path(id ?? undefined),
        body: toPersonaBody(input)
      })
      // 网页端把 item error 当作已创建处理，提示平台返回的文字
      if (result.kind === 'rejected' && result.code === 'item error')
        return ok({ id: '', notice: result.message })
      return mapResult(result, (d) => ({
        id: readString(asRecord(d)['suit_id'], id ?? ''),
        notice: ''
      }))
    },
    act: async (request, approval) =>
      toNull(
        await transport.request({
          // 催促审核是 POST，其余状态动作是 PUT
          method: request.action === 'remind' ? 'POST' : 'PUT',
          path: changeSuitStatus.path(request.id, request.action),
          body: actionBody(request),
          ...withApproval(approval)
        })
      ),
    remove: async (id, approval) =>
      toNull(
        await transport.request({
          method: 'DELETE',
          path: deleteItem.path('pe_persona', id),
          ...withApproval(approval)
        })
      )
  }
}

export function createPersonaService(transport: Transport): PersonaService {
  return { ...createReads(transport), ...createWrites(transport) }
}
