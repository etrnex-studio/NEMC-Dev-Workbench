import { defineRoute, type AnyRoute } from '../../../../ipc/router'
import { approve } from '../../webapp.approve'
import type { WebappContext } from '../../webapp.context'
import {
  goodsActSchema,
  goodsRemoveSchema,
  goodsSchema,
  lobbyListSchema,
  lobbySchema,
  saveGoodsSchema,
  saveGroupsSchema,
  saveWindowSchema,
  scheduleWindowSchema
} from './lobby.schema'
import type { LobbyPageService } from './lobby.service'

function readRoutes({ gate }: WebappContext, page: LobbyPageService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'lobby:list',
      schema: lobbyListSchema,
      handle: (query) => gate.read((c) => c.resources.lobby.list(query))
    }),
    defineRoute({
      channel: 'lobby:groups',
      schema: lobbySchema,
      handle: ({ lobbyId }) => gate.read((c) => c.resources.lobby.groups(lobbyId))
    }),
    defineRoute({
      channel: 'lobby:show-window',
      schema: lobbySchema,
      handle: ({ lobbyId }) => page.showWindow(lobbyId)
    }),
    defineRoute({
      channel: 'lobby:stock',
      schema: lobbySchema,
      handle: ({ lobbyId }) => page.stock(lobbyId)
    }),
    defineRoute({
      channel: 'lobby:goods',
      schema: goodsSchema,
      handle: ({ lobbyId, goodsId }) => page.goodsDetail(lobbyId, goodsId)
    })
  ]
}

// 状态动作与删除在界面上逐项确认后才会调用
function writeRoutes(ctx: WebappContext, page: LobbyPageService): AnyRoute[] {
  const { gate } = ctx
  return [
    defineRoute({
      channel: 'lobby:save-goods',
      schema: saveGoodsSchema,
      handle: (request) => page.saveGoods(request)
    }),
    defineRoute({
      channel: 'lobby:act',
      schema: goodsActSchema,
      handle: (request) =>
        gate.write('handleGoodByGameType', (c) =>
          c.resources.lobby.act(request, approve(ctx, request.lobbyId, request.action))
        )
    }),
    defineRoute({
      channel: 'lobby:remove',
      schema: goodsRemoveSchema,
      handle: ({ lobbyId, goodsIds }) =>
        gate.write('handleDeleteGood', (c) =>
          c.resources.lobby.remove(lobbyId, goodsIds, approve(ctx, lobbyId, 'delete_good'))
        )
    }),
    defineRoute({
      channel: 'lobby:save-window',
      schema: saveWindowSchema,
      handle: ({ lobbyId, edits, submit }) =>
        gate.write('postGoodsListByGameType', (c) =>
          c.resources.lobby.saveShowWindow(
            lobbyId,
            { edits, submit },
            submit ? approve(ctx, lobbyId, 'submit') : undefined
          )
        )
    }),
    defineRoute({
      channel: 'lobby:schedule-window',
      schema: scheduleWindowSchema,
      handle: ({ lobbyId, at }) =>
        gate.write('postGoodsListByGameType', (c) =>
          c.resources.lobby.scheduleShowWindow(lobbyId, at, approve(ctx, lobbyId, 'appoint_submit'))
        )
    }),
    defineRoute({
      channel: 'lobby:save-groups',
      schema: saveGroupsSchema,
      handle: ({ lobbyId, groups }) => page.saveGroups(lobbyId, groups)
    })
  ]
}

/** 联机大厅商品的 IPC 路由。 */
export function lobbyRoutes(ctx: WebappContext, page: LobbyPageService): AnyRoute[] {
  return [...readRoutes(ctx, page), ...writeRoutes(ctx, page)]
}
