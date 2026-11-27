import { voucherBody } from '../../../files/filepicker'
import {
  asArray,
  asRecord,
  readFlag,
  readNumber,
  readString,
  type Page,
  type Raw
} from '../../../mapping/read'
import { readStatus, readTime } from '../context.mapper'
import type {
  GoodsDetail,
  GoodsGroup,
  GoodsImage,
  GoodsInput,
  GoodsRow,
  GoodsUpload,
  LobbyRow,
  LobbySortKey,
  LobbyShowWindow,
  LobbyWindowEdit
} from './lobby.types'

export const LOBBY_SORT: Readonly<Record<LobbySortKey, string>> = {
  name: 'item_name',
  onlineCount: 'online_count',
  totalCount: 'total_count'
}

const SLIDER_KEYS = ['slider1', 'slider2', 'slider3'] as const

export function toLobbyPage(data: unknown): Page<LobbyRow> {
  const d = asRecord(data)
  const items = asArray(d['items']).map((raw) => {
    const r = asRecord(raw)
    return {
      id: readString(r['item_id']),
      name: readString(r['item_name']),
      top: readFlag(r['is_top']),
      onlineCount: readNumber(r['online_count']),
      totalCount: readNumber(r['total_count'])
    }
  })
  return { items, total: readNumber(d['count']) }
}

export function toGroups(data: unknown): GoodsGroup[] {
  return asArray(asRecord(data)['groups']).map((raw) => {
    const r = asRecord(raw)
    return { id: readString(r['group_id']), name: readString(r['name']) }
  })
}

function toGoodsRow(raw: unknown): GoodsRow {
  const r = asRecord(raw)
  return {
    id: readString(r['goods_id']),
    name: readString(r['name']),
    groupId: readString(r['group_id']),
    order: readNumber(r['order']),
    price: readNumber(r['price']),
    priceType: readString(r['price_type']) || 'diamond',
    status: readStatus(r['status']),
    rejectMessage: readString(r['reject_msg']),
    imageUrl: readString(asRecord(r['mall_image'])['url'])
  }
}

export function toGoodsList(data: unknown): GoodsRow[] {
  return asArray(asRecord(data)['goods']).map(toGoodsRow)
}

export function toShowWindow(data: unknown): LobbyShowWindow {
  const d = asRecord(data)
  return { goods: toGoodsList(d), appointOnlineAt: readTime(d['good_appoint_online_time']) }
}

function toImage(value: unknown): GoodsImage | null {
  const r = asRecord(value)
  const url = readString(r['url'])
  return url ? { url, title: readString(r['title']) } : null
}

export function toGoodsDetail(id: string, data: unknown): GoodsDetail {
  const d = asRecord(data)
  return {
    id,
    name: readString(d['name']),
    brief: readString(d['brief']),
    command: readString(d['command']),
    price: readNumber(d['price']),
    priceType: readString(d['price_type']) || 'free',
    purchaseLimit: readNumber(d['purchase_limit'], -1),
    purchaseScenes: asArray(d['purchase_scene']).map((s) => readNumber(s)),
    groupId: readString(d['group_id']),
    chargeType: readString(d['charge_type']),
    chargeDesc: readString(d['charge_desc']),
    info: readString(d['info']),
    cover: toImage(d['mall_image']),
    sliders: SLIDER_KEYS.map((key) => toImage(d[key]))
  }
}

const uploadBody = (u: GoodsUpload): Raw => ({ ...voucherBody(u.voucher), title: u.title })

/** 表单全部字段，加上本次新上传的图片（上传凭证加 title）。 */
export function toGoodsBody(input: GoodsInput): Raw {
  const sliders = Object.fromEntries(
    SLIDER_KEYS.flatMap((key, i) => {
      const upload = input.sliders[i]
      return upload ? [[key, uploadBody(upload)]] : []
    })
  )
  return {
    name: input.name,
    brief: input.brief,
    command: input.command,
    price: input.price,
    price_type: input.priceType,
    purchase_limit: input.purchaseLimit,
    purchase_scene: input.purchaseScenes,
    group_id: input.groupId,
    charge_type: input.chargeType,
    charge_desc: input.chargeDesc,
    info: input.info,
    ...(input.cover ? { mall_image: uploadBody(input.cover) } : {}),
    ...sliders
  }
}

export const toEditsBody = (edits: readonly LobbyWindowEdit[]): Raw => ({
  edits: edits.map((e) => ({ goods_id: e.goodsId, group_id: e.groupId, order: e.order }))
})
