import type { NemcClient } from '@workbench/nemc-api'
import { fail, isOk, mapOk, ok, type Result } from '@workbench/shared'
import type {
  GoodsDetailView,
  GoodsFormInput,
  GoodsGroup,
  GoodsRow,
  GoodsUploadInput,
  GroupDraft,
  LobbyShowWindow
} from '../../../../../shared/dto/resources'
import { safeImageUrl } from '../../../../infra/image-url'
import type { EditorUploads, UploadLookup } from '../../editor/editor.uploads'
import { approve } from '../../webapp.approve'
import type { WebappContext } from '../../webapp.context'

type Client = NemcClient
type GoodsDetail = Awaited<ReturnType<Client['resources']['lobby']['goodsDetail']>>
type GoodsInput = Parameters<Client['resources']['lobby']['saveGoods']>[2]

const withSafeImages = <T extends { imageUrl: string }>(rows: readonly T[]): T[] =>
  rows.map((r) => ({ ...r, imageUrl: safeImageUrl(r.imageUrl) }))

function toGoodsView(result: GoodsDetail): Result<GoodsDetailView> {
  if (!isOk(result)) return result
  const d = result.value
  const image = (i: { url: string; title: string } | null) =>
    i && safeImageUrl(i.url) ? { ...i, url: safeImageUrl(i.url) } : null
  return ok({
    // 网页端的商品介绍是纯文本输入框，原样显示
    ...d,
    cover: image(d.cover),
    sliders: d.sliders.map(image)
  })
}

/** 新上传的图片按地址换成上传凭证（网页端发 {body, file_type, sign, title}）；找不到说明上传已失效。 */
function withVouchers(input: GoodsFormInput, uploads: UploadLookup): Result<GoodsInput> {
  const convert = (u: GoodsUploadInput | null) => {
    if (!u) return null
    const voucher = uploads.voucherFor(u.url)
    return voucher ? { voucher, title: u.title } : undefined
  }
  const cover = convert(input.cover)
  const sliders = input.sliders.map(convert)
  if (cover === undefined || sliders.includes(undefined)) {
    return fail('invalid', '图片的上传结果已失效，请重新上传', { code: 'upload_expired' })
  }
  return ok({ ...input, cover, sliders: sliders.map((s) => s ?? null) })
}

type GroupWrite = <T>(call: (c: Client) => Promise<Result<T>>) => Promise<Result<T>>

async function renameGroups(
  write: GroupWrite,
  current: readonly GoodsGroup[],
  { lobbyId, drafts }: { lobbyId: string; drafts: readonly GroupDraft[] }
): Promise<Result<null>> {
  for (const draft of drafts) {
    const before = current.find((g) => g.id === draft.id)
    if (!draft.id || !before || before.name === draft.name) continue
    const group = { id: draft.id, name: draft.name }
    const renamed = await write((c) => c.resources.lobby.renameGroup(lobbyId, group))
    if (!isOk(renamed)) return renamed
  }
  return ok(null)
}

/** 新增没有 ID 的分类，返回按界面顺序排列的全部分类 ID。 */
async function addGroups(
  write: GroupWrite,
  { lobbyId, drafts }: { lobbyId: string; drafts: readonly GroupDraft[] }
): Promise<Result<string[]>> {
  const ids: string[] = []
  for (const draft of drafts) {
    const added = draft.id
      ? ok({ id: draft.id })
      : await write((c) => c.resources.lobby.addGroup(lobbyId, draft.name))
    if (!isOk(added)) return added
    ids.push(added.value.id)
  }
  return ok(ids)
}

/** 分类编辑：先改名、再新增、再删除，全部完成后按界面顺序排序（与网页端一致）。 */
async function saveGroups(
  ctx: WebappContext,
  lobbyId: string,
  drafts: readonly GroupDraft[]
): Promise<Result<GoodsGroup[]>> {
  const current = await ctx.gate.read((c) => c.resources.lobby.groups(lobbyId))
  if (!isOk(current)) return current
  const write: GroupWrite = (call) => ctx.gate.write('operateGroupByGameType', call)
  const renamed = await renameGroups(write, current.value, { lobbyId, drafts })
  if (!isOk(renamed)) return renamed
  const ids = await addGroups(write, { lobbyId, drafts })
  if (!isOk(ids)) return ids
  for (const group of current.value.filter((g) => !ids.value.includes(g.id))) {
    const removed = await write((c) =>
      c.resources.lobby.deleteGroup(lobbyId, group.id, approve(ctx, lobbyId, 'delete'))
    )
    if (!isOk(removed)) return removed
  }
  const sorted = await ctx.gate.write('sortGroupByGameType', (c) =>
    c.resources.lobby.sortGroups(lobbyId, ids.value)
  )
  if (!isOk(sorted)) return sorted
  return ctx.gate.read((c) => c.resources.lobby.groups(lobbyId))
}

interface GoodsSave {
  readonly lobbyId: string
  readonly goodsId: string | null
  readonly input: GoodsFormInput
}

export interface LobbyPageService {
  /** 橱窗与库存的商品图片只保留可以显示的地址。 */
  showWindow(lobbyId: string): Promise<Result<LobbyShowWindow>>
  stock(lobbyId: string): Promise<Result<GoodsRow[]>>
  goodsDetail(lobbyId: string, goodsId: string): Promise<Result<GoodsDetailView>>
  saveGoods(request: GoodsSave): Promise<Result<null>>
  saveGroups(lobbyId: string, drafts: readonly GroupDraft[]): Promise<Result<GoodsGroup[]>>
}

export function createLobbyPageService(
  ctx: WebappContext,
  uploads: EditorUploads
): LobbyPageService {
  const { gate } = ctx
  return {
    showWindow: async (lobbyId) =>
      mapOk(await gate.read((c) => c.resources.lobby.showWindow(lobbyId)), (window) => ({
        ...window,
        goods: withSafeImages(window.goods)
      })),
    stock: async (lobbyId) =>
      mapOk(await gate.read((c) => c.resources.lobby.stock(lobbyId)), withSafeImages),
    goodsDetail: async (lobbyId, goodsId) =>
      toGoodsView(await gate.read((c) => c.resources.lobby.goodsDetail(lobbyId, goodsId))),
    saveGoods: async ({ lobbyId, goodsId, input }) => {
      const goods = withVouchers(input, await uploads.current())
      if (!isOk(goods)) return goods
      return gate.write('postGoodsByGameType', (c) =>
        c.resources.lobby.saveGoods(lobbyId, goodsId, goods.value)
      )
    },
    saveGroups: (lobbyId, drafts) => saveGroups(ctx, lobbyId, drafts)
  }
}
