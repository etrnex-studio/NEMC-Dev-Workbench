import type { FileVoucher } from '../../../files/filepicker'
import type { ResourceSort, ResourceStatus } from '../common.types'

export type LobbySortKey = 'name' | 'onlineCount' | 'totalCount'

export interface LobbyListQuery {
  readonly start: number
  readonly span: number
  readonly sort?: ResourceSort<LobbySortKey>
}

export interface LobbyRow {
  readonly id: string
  readonly name: string
  readonly top: boolean
  readonly onlineCount: number
  readonly totalCount: number
}

export interface GoodsGroup {
  readonly id: string
  readonly name: string
}

export interface GoodsRow {
  readonly id: string
  readonly name: string
  /** 未分类时为空字符串。 */
  readonly groupId: string
  readonly order: number
  readonly price: number
  /** 缺省按钻石；gift 为承接礼包商品，不能下架与删除。 */
  readonly priceType: string
  readonly status: ResourceStatus
  readonly rejectMessage: string
  readonly imageUrl: string
}

export interface LobbyShowWindow {
  readonly goods: readonly GoodsRow[]
  readonly appointOnlineAt: number | null
}

export interface GoodsImage {
  readonly url: string
  readonly title: string
}

export interface GoodsDetail {
  readonly id: string
  readonly name: string
  readonly brief: string
  readonly command: string
  readonly price: number
  readonly priceType: string
  /** -1 表示不限次数。 */
  readonly purchaseLimit: number
  /** 1 资源中心联机大厅道具橱窗可见，2 游戏内道具橱窗可见。 */
  readonly purchaseScenes: readonly number[]
  readonly groupId: string
  readonly chargeType: string
  readonly chargeDesc: string
  readonly info: string
  readonly cover: GoodsImage | null
  /** 轮播图 1–3，没有的为 null。 */
  readonly sliders: readonly (GoodsImage | null)[]
}

/** 本次新上传的商品图片：上传凭证加文件名（网页端为 {body, file_type, sign, title}）。 */
export interface GoodsUpload {
  readonly voucher: FileVoucher
  readonly title: string
}

export interface GoodsInput {
  readonly name: string
  readonly brief: string
  readonly command: string
  readonly price: number
  readonly priceType: string
  readonly purchaseLimit: number
  readonly purchaseScenes: readonly number[]
  readonly groupId: string
  readonly chargeType: string
  readonly chargeDesc: string
  readonly info: string
  /** 只放本次新上传的图片；没有更换的不发送。 */
  readonly cover: GoodsUpload | null
  readonly sliders: readonly (GoodsUpload | null)[]
}

export type GoodsAction =
  'reviewing' | 'cancel_review' | 'online' | 'offline' | 'self_test' | 'cancel_self_test'

export interface LobbyWindowEdit {
  readonly goodsId: string
  readonly groupId: string
  readonly order: number
}
