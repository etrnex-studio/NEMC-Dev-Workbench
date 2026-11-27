import type { FileVoucher } from '../../../files/filepicker'
import type { ResourceSort, ResourceStatus } from '../common.types'

export type ComboSortKey = 'name' | 'createdAt' | 'reviewAppliedAt' | 'status'

export interface ComboListQuery {
  readonly keyword: string
  /** 多选状态；为空或含 all 时不筛选。 */
  readonly statuses: readonly string[]
  readonly start: number
  readonly span: number
  readonly sort?: ResourceSort<ComboSortKey>
}

export interface ComboRow {
  readonly id: string
  readonly name: string
  readonly createdAt: number | null
  readonly reviewAppliedAt: number | null
  readonly status: ResourceStatus
  /** 整合包由本人创建；合作整合包的参与者为 false。 */
  readonly isCreator: boolean
  readonly urgent: boolean
  readonly weakOffline: boolean
  readonly appointOnlineAt: number | null
  readonly onlineAt: number | null
}

/** 折扣：percent 为百分数（90 表示 9 折）；基础折扣没有时段。 */
export interface ComboDiscount {
  readonly percent: number
  /** 毫秒；结束时刻为所选结束日的 23:59:59。 */
  readonly beginAt: number | null
  readonly endAt: number | null
}

export interface ComboItem {
  readonly id: string
  readonly name: string
  /** 资源所属开发者的昵称。 */
  readonly developer: string
  readonly confirmed: boolean
  /** 手机版资源类型码（pri_type）。 */
  readonly typeId: number
  readonly core: boolean
  readonly price: number
  readonly priceType: string
  readonly status: ResourceStatus
  /** 同步资源按地图计算。 */
  readonly sync: boolean
  readonly priceRank: number
  readonly earlyAccess: boolean
}

export interface ComboImage {
  readonly channelId: number
  readonly url: string
}

export interface ComboVideo {
  readonly url: string
  readonly size: number
  readonly coverUrl: string
}

export interface ComboMember {
  readonly avatarUrl: string
  readonly nickname: string
}

/** 合作整合包；step 为步骤条下标：添加模组 0 → 添加锁定 1 → 全员确认 2 → 最终确认 3 → 提交审核 4（5 为已提交）。 */
export interface ComboUnion {
  /** 服务端 union_status；为 1 时参与者可以添加资源。 */
  readonly serverStatus: number
  readonly step: number
  readonly members: readonly ComboMember[]
  readonly shareToken: string
  readonly shareTokenExpireAt: number | null
}

export interface ComboDetail {
  readonly id: string
  readonly name: string
  readonly status: ResourceStatus
  readonly onlineAt: number | null
  /** 0 普通、1 纯皮肤、2 纯地图、3 纯 add_ons；没有时为 null。 */
  readonly packType: number | null
  readonly isCreator: boolean
  readonly defaultDiscount: ComboDiscount | null
  readonly timeLimitDiscounts: readonly ComboDiscount[]
  readonly items: readonly ComboItem[]
  readonly infoHtml: string
  readonly updateSummary: string
  readonly images: readonly ComboImage[]
  readonly video: ComboVideo | null
  readonly weakOffline: boolean
  readonly weakOfflineReason: string
  readonly union: ComboUnion | null
}

/** 本次新上传的图片带凭证（网页端发签名对象），原有图片只有地址。 */
export interface ComboImageInput extends ComboImage {
  readonly required: boolean
  readonly version: string
  readonly voucher: FileVoucher | null
}

export interface ComboVideoInput extends ComboVideo {
  readonly videoVoucher: FileVoucher | null
  readonly coverVoucher: FileVoucher | null
}

export interface ComboInput {
  readonly name: string
  readonly defaultDiscount: number
  readonly timeLimitDiscounts: readonly {
    readonly percent: number
    readonly beginAt: number
    readonly endAt: number
  }[]
  /** 资源的展示顺序；提交时只发 item_id 与 is_core。 */
  readonly items: readonly { readonly id: string; readonly core: boolean }[]
  readonly infoHtml: string
  readonly updateSummary: string
  readonly images: readonly ComboImageInput[]
  readonly video: ComboVideoInput | null
  readonly weakOffline: boolean
  readonly weakOfflineReason: string
}

export type ComboAction =
  'cancel_review' | 'self_test' | 'cancel_self_test' | 'urgent' | 'online' | 'appoint_online'

export type ComboOwnerAction = 'lock_edit' | 'open_edit' | 'final_confirm'

export interface ComboShareLink {
  readonly token: string
  readonly expireAt: number | null
}

/** 添加资源弹窗：本人的手机版资源。 */
export interface ComboPeItemQuery {
  readonly keyword: string
  readonly types: readonly number[]
  readonly start: number
  readonly span: number
}

export interface ComboPeItem {
  readonly id: string
  readonly name: string
  readonly typeId: number
  readonly createdAt: number | null
  readonly reviewAppliedAt: number | null
  readonly price: number
  readonly priceType: string
  readonly status: ResourceStatus
  readonly sync: boolean
  readonly priceRank: number
  readonly earlyAccess: boolean
}

/** 同步核心模组信息：核心模组的详情与图片集。 */
export interface ComboCoreInfo {
  readonly infoHtml: string
  readonly images: readonly ComboImage[]
}
