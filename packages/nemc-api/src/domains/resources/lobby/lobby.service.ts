import type { Result } from '@workbench/shared'
import type { ReviewApproval } from '../../../approval/approval'
import {
  getGoodGroupsByGameType,
  getGoodsDetailByGameType,
  getGoodsListByGameType,
  getGoodsSummary,
  handleDeleteGood,
  handleGoodByGameType,
  operateGroupByGameType,
  postGoodsByGameType,
  postGoodsListByGameType,
  sortGroupByGameType
} from '../../../endpoints/endpoints.gen'
import { asRecord, readString, type Page } from '../../../mapping/read'
import type { Transport } from '../../../transport/transport'
import { platformTime } from '../context.mapper'
import { mapResult, toNull, withApproval } from '../review-approval'
import {
  LOBBY_SORT,
  toEditsBody,
  toGoodsBody,
  toGoodsDetail,
  toGoodsList,
  toGroups,
  toLobbyPage,
  toShowWindow
} from './lobby.mapper'
import type {
  GoodsAction,
  GoodsDetail,
  GoodsGroup,
  GoodsInput,
  GoodsRow,
  LobbyListQuery,
  LobbyRow,
  LobbyShowWindow,
  LobbyWindowEdit
} from './lobby.types'

// 工作台只做手机版联机大厅；其他 gameType 属于网络游戏服务器
const PE = 'pe'

interface GoodsActionRequest {
  readonly lobbyId: string
  readonly action: GoodsAction
  readonly goodsIds: readonly string[]
}

export interface LobbyService {
  list(query: LobbyListQuery): Promise<Result<Page<LobbyRow>>>
  groups(lobbyId: string): Promise<Result<GoodsGroup[]>>
  showWindow(lobbyId: string): Promise<Result<LobbyShowWindow>>
  stock(lobbyId: string): Promise<Result<GoodsRow[]>>
  goodsDetail(lobbyId: string, goodsId: string): Promise<Result<GoodsDetail>>
  /** goodsId 为 null 时新建。 */
  saveGoods(lobbyId: string, goodsId: string | null, input: GoodsInput): Promise<Result<null>>
  act(request: GoodsActionRequest, approval?: ReviewApproval): Promise<Result<null>>
  remove(
    lobbyId: string,
    goodsIds: readonly string[],
    approval?: ReviewApproval
  ): Promise<Result<null>>
  /** submit 为真时提交橱窗（直接在客户端上架，须附审批凭证），否则只保存。 */
  saveShowWindow(
    lobbyId: string,
    input: { readonly edits: readonly LobbyWindowEdit[]; readonly submit: boolean },
    approval?: ReviewApproval
  ): Promise<Result<null>>
  /** 定时提交橱窗；at 为 null 时取消定时。 */
  scheduleShowWindow(
    lobbyId: string,
    at: number | null,
    approval?: ReviewApproval
  ): Promise<Result<null>>
  addGroup(lobbyId: string, name: string): Promise<Result<{ id: string }>>
  renameGroup(lobbyId: string, group: GoodsGroup): Promise<Result<null>>
  deleteGroup(lobbyId: string, groupId: string, approval?: ReviewApproval): Promise<Result<null>>
  sortGroups(lobbyId: string, groupIds: readonly string[]): Promise<Result<null>>
}

type Reads = Pick<LobbyService, 'list' | 'groups' | 'showWindow' | 'stock' | 'goodsDetail'>

function createReads(transport: Transport): Reads {
  const get = (path: string, query?: Record<string, string | number | undefined>) =>
    transport.request({ method: 'GET', path, query })
  return {
    list: async (q) => {
      const query = {
        start: q.start,
        span: q.span,
        sort: q.sort ? LOBBY_SORT[q.sort.key] : undefined,
        order: q.sort?.order
      }
      return mapResult(await get(getGoodsSummary.path(PE), query), toLobbyPage)
    },
    groups: async (id) => mapResult(await get(getGoodGroupsByGameType.path(PE, id)), toGroups),
    showWindow: async (id) =>
      mapResult(
        await get(getGoodsListByGameType.path(PE, id, 'show-window'), { span: 0 }),
        toShowWindow
      ),
    stock: async (id) =>
      mapResult(
        await get(getGoodsListByGameType.path(PE, id, undefined), { span: 0 }),
        toGoodsList
      ),
    goodsDetail: async (id, goodsId) =>
      mapResult(await get(getGoodsDetailByGameType.path(PE, id, goodsId)), (d) =>
        toGoodsDetail(goodsId, d)
      )
  }
}

type GroupWrites = Pick<LobbyService, 'addGroup' | 'renameGroup' | 'deleteGroup' | 'sortGroups'>

// 分类与商品状态端点的方法随动作而定，catalog 中没有固定方法
function createGroupWrites(transport: Transport): GroupWrites {
  return {
    addGroup: async (id, name) =>
      mapResult(
        await transport.request({
          method: 'POST',
          path: operateGroupByGameType.path(PE, id, undefined),
          body: { name }
        }),
        (d) => ({ id: readString(asRecord(d)['group_id']) })
      ),
    renameGroup: async (id, group) =>
      toNull(
        await transport.request({
          method: 'PUT',
          path: operateGroupByGameType.path(PE, id, group.id),
          body: { name: group.name }
        })
      ),
    deleteGroup: async (id, groupId, approval) =>
      toNull(
        await transport.request({
          method: 'DELETE',
          path: operateGroupByGameType.path(PE, id, groupId),
          ...withApproval(approval)
        })
      ),
    sortGroups: async (id, groupIds) =>
      toNull(
        await transport.request({
          method: 'PUT',
          path: sortGroupByGameType.path(PE, id),
          body: { groups: groupIds }
        })
      )
  }
}

type Writes = Omit<LobbyService, keyof Reads | keyof GroupWrites>

function createWrites(transport: Transport): Writes {
  return {
    saveGoods: async (id, goodsId, input) =>
      toNull(
        await transport.request({
          method: goodsId ? 'PUT' : 'POST',
          path: postGoodsByGameType.path(PE, id, goodsId ?? undefined),
          body: toGoodsBody(input)
        })
      ),
    act: async (request, approval) =>
      toNull(
        await transport.request({
          method: 'PUT',
          path: handleGoodByGameType.path(PE, request.lobbyId, request.action),
          body: { goods_id_list: request.goodsIds },
          ...withApproval(approval)
        })
      ),
    remove: async (id, goodsIds, approval) =>
      toNull(
        await transport.request({
          method: 'POST',
          path: handleDeleteGood.path(PE, id),
          body: { goods_id_list: goodsIds },
          ...withApproval(approval)
        })
      ),
    saveShowWindow: async (id, { edits, submit }, approval) =>
      toNull(
        await transport.request({
          method: 'POST',
          path: postGoodsListByGameType.path(PE, id, submit ? 'submit' : 'save'),
          body: toEditsBody(edits),
          ...(submit ? withApproval(approval) : {})
        })
      ),
    scheduleShowWindow: async (id, at, approval) =>
      toNull(
        await transport.request({
          method: 'POST',
          path: postGoodsListByGameType.path(PE, id, 'appoint_submit'),
          body: { appoint_online_time: at === null ? null : platformTime(at) },
          ...withApproval(approval)
        })
      )
  }
}

export function createLobbyService(transport: Transport): LobbyService {
  return {
    ...createReads(transport),
    ...createGroupWrites(transport),
    ...createWrites(transport)
  }
}
