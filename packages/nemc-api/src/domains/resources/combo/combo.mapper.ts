import {
  asArray,
  asRecord,
  readFlag,
  readNumber,
  readSeconds,
  readString,
  type Page,
  type Raw
} from '../../../mapping/read'
import { voucherBody, type FileVoucher } from '../../../files/filepicker'
import { readStatus, readTime } from '../context.mapper'
import type {
  ComboDetail,
  ComboDiscount,
  ComboImage,
  ComboInput,
  ComboItem,
  ComboRow,
  ComboShareLink,
  ComboSortKey,
  ComboUnion,
  ComboCoreInfo,
  ComboPeItem
} from './combo.types'

export const COMBO_SORT: Readonly<Record<ComboSortKey, string>> = {
  name: 'item_name',
  createdAt: 'create_time',
  reviewAppliedAt: 'apply_review_time',
  status: 'status'
}

function toRow(raw: unknown): ComboRow {
  const r = asRecord(raw)
  return {
    id: readString(r['item_id']),
    name: readString(r['item_name']),
    createdAt: readTime(r['create_time']),
    reviewAppliedAt: readTime(r['apply_review_time']),
    status: readStatus(r['status']),
    isCreator: readFlag(r['is_creator']),
    urgent: readFlag(r['urgent_status']),
    weakOffline: readFlag(r['weak_offline']),
    appointOnlineAt: readTime(r['appoint_online_time']),
    onlineAt: readTime(r['online_time'])
  }
}

export function toComboPage(data: unknown): Page<ComboRow> {
  const d = asRecord(data)
  return { items: asArray(d['data']).map(toRow), total: readNumber(d['count']) }
}

function toDiscount(raw: unknown): ComboDiscount {
  const r = asRecord(raw)
  return {
    percent: readNumber(r['discount']),
    beginAt: readNumber(r['begin_at']) ? readSeconds(r['begin_at']) : null,
    endAt: readNumber(r['end_at']) ? readSeconds(r['end_at']) : null
  }
}

/** 资源行；开发者 ID（urs）不读取。 */
function toItem(raw: unknown): ComboItem {
  const r = asRecord(raw)
  return {
    id: readString(r['item_id']),
    name: readString(r['item_name']),
    developer: readString(r['nickname']),
    confirmed: readFlag(r['is_confirm']),
    typeId: readNumber(r['pri_type']),
    core: readFlag(r['is_core']),
    price: readNumber(r['price']),
    priceType: readString(r['price_type']),
    status: readStatus(r['status']),
    sync: readFlag(r['is_sync']),
    priceRank: readNumber(r['price_rank']),
    earlyAccess: readFlag(r['is_ea'])
  }
}

const toImages = (value: unknown): ComboImage[] =>
  asArray(value)
    .map(asRecord)
    .map((c) => ({ channelId: readNumber(c['channel_id']), url: readString(c['channel_url']) }))
    .filter((c) => c.url !== '' && c.channelId !== 7)

/** 服务端 union_status 换算成步骤条下标：1 → 0，4 且已提交 → 5，其余不变。 */
export function unionStep(serverStatus: number, status: string): number {
  if (serverStatus === 1) return 0
  if (serverStatus === 4 && status !== 'init') return 5
  return serverStatus
}

function toUnion(d: Raw): ComboUnion | null {
  if (!readFlag(d['is_union'])) return null
  const serverStatus = readNumber(d['union_status'])
  return {
    serverStatus,
    step: unionStep(serverStatus, readString(d['status'])),
    members: asArray(d['union_dev_infos']).map((m) => {
      const r = asRecord(m)
      return { avatarUrl: readString(r['head_img']), nickname: readString(r['nickname']) }
    }),
    shareToken: readString(d['share_token']),
    shareTokenExpireAt: readSeconds(d['share_token_expire'])
  }
}

function toVideo(value: unknown): ComboDetail['video'] {
  const v = asRecord(asArray(value)[0])
  const url = readString(v['url'])
  return url ? { url, size: readNumber(v['size']), coverUrl: readString(v['cover']) } : null
}

export function toComboDetail(id: string, data: unknown): ComboDetail {
  const d = asRecord(data)
  const packType = readNumber(d['pack_type'], -1)
  const base = asArray(d['default_discount'])[0]
  return {
    id,
    name: readString(d['item_name']),
    status: readStatus(d['status']),
    onlineAt: readTime(d['online_time']),
    packType: packType >= 0 ? packType : null,
    isCreator: readFlag(d['is_creator']),
    defaultDiscount: base === undefined ? null : toDiscount(base),
    timeLimitDiscounts: asArray(d['time_limit_discount']).map(toDiscount),
    items: asArray(d['relate_item_list']).map(toItem),
    infoHtml: readString(d['info']),
    updateSummary: readString(d['update_summary']),
    images: toImages(d['channel']),
    video: toVideo(d['video_info_list']),
    weakOffline: readFlag(d['weak_offline']),
    weakOfflineReason: readString(d['weak_offline_reason']),
    union: toUnion(d)
  }
}

const discountBody = (percent: number, beginAt: number, endAt: number) => ({
  discount: percent,
  vip_discount: percent,
  begin_at: Math.floor(beginAt / 1000),
  end_at: Math.floor(endAt / 1000)
})

/**
 * 保存的请求体：与网页端一样以详情响应为底（字段多余由服务端忽略），
 * 覆盖表单字段并删除 pack_type；资源只发 item_id 与 is_core。
 */
/** 新上传的文件发签名对象，原有的发地址（与网页端的图片与视频上传控件一致）。 */
const urlOrVoucher = (url: string, voucher: FileVoucher | null) =>
  voucher ? voucherBody(voucher) : url

export function toComboBody(input: ComboInput, detail: unknown): Raw {
  const { pack_type: _packType, ...rest } = asRecord(detail)
  return {
    ...rest,
    item_name: input.name,
    default_discount: [discountBody(input.defaultDiscount, 0, 0)],
    time_limit_discount: input.timeLimitDiscounts.map((d) =>
      discountBody(d.percent, d.beginAt, d.endAt)
    ),
    relate_item_list: input.items.map((i) => ({ item_id: i.id, is_core: i.core })),
    info: input.infoHtml,
    update_summary: input.updateSummary,
    channel: input.images.map((c) => ({
      channel_id: c.channelId,
      channel_url: urlOrVoucher(c.url, c.voucher),
      channel_required: c.required,
      version: c.version
    })),
    video_info_list: input.video
      ? [
          {
            url: urlOrVoucher(input.video.url, input.video.videoVoucher),
            size: input.video.size,
            cover: urlOrVoucher(input.video.coverUrl, input.video.coverVoucher)
          }
        ]
      : [],
    weak_offline: input.weakOffline,
    weak_offline_reason: input.weakOffline ? input.weakOfflineReason : ''
  }
}

export function toShareLink(data: unknown): ComboShareLink {
  const d = asRecord(data)
  return { token: readString(d['share_token']), expireAt: readSeconds(d['share_token_expire']) }
}

function toPeItem(raw: unknown): ComboPeItem {
  const r = asRecord(raw)
  return {
    id: readString(r['item_id']),
    name: readString(r['item_name']),
    typeId: readNumber(r['pri_type']),
    createdAt: readTime(r['create_time']),
    reviewAppliedAt: readTime(r['apply_review_time']),
    price: readNumber(r['price']),
    priceType: readString(r['price_type']),
    status: readStatus(r['status']),
    sync: readFlag(r['is_sync']),
    priceRank: readNumber(r['price_rank']),
    earlyAccess: readFlag(r['is_ea'])
  }
}

export function toPeItemPage(data: unknown): Page<ComboPeItem> {
  const d = asRecord(data)
  return { items: asArray(d['item']).map(toPeItem), total: readNumber(d['count']) }
}

export function toCoreModInfo(data: unknown): ComboCoreInfo {
  const d = asRecord(data)
  return { infoHtml: readString(d['info']), images: toImages(d['channel']) }
}
