/** 手机版其他资源（整合包、联机大厅商品、个性化皮肤）的视图模型；语义类型复用 nemc-api，只做 import type。 */
import type {
  ComboAction,
  ComboDetail,
  ComboImage,
  ComboImageInput,
  ComboItem,
  ComboListQuery,
  ComboMember,
  ComboOwnerAction,
  ComboPeItem,
  ComboPeItemQuery,
  ComboRow,
  ComboShareLink,
  ComboSortKey,
  ComboVideo,
  GoodsAction,
  GoodsDetail,
  GoodsGroup,
  GoodsRow,
  LobbyListQuery,
  LobbyRow,
  LobbyShowWindow,
  LobbySortKey,
  LobbyWindowEdit,
  Page,
  PersonaAction,
  PersonaDetail,
  PersonaListQuery,
  PersonaPart,
  PersonaRow,
  PersonaSaved,
  PersonaSortKey,
  PersonaTypeGroup,
  ResourceCode,
  ResourceImageSlot,
  ResourcePriceType,
  ResourceReviewOutcome,
  ResourceSortOrder,
  ResourceStatus,
  ResourcesConsts,
  ResourcesUser
} from '@workbench/nemc-api'

export type {
  ComboItem,
  ComboListQuery,
  ComboOwnerAction,
  ComboPeItem,
  ComboPeItemQuery,
  ComboRow,
  ComboShareLink,
  ComboSortKey,
  GoodsAction,
  GoodsGroup,
  GoodsRow,
  LobbyListQuery,
  LobbyRow,
  LobbyShowWindow,
  LobbySortKey,
  LobbyWindowEdit,
  Page,
  PersonaAction,
  PersonaListQuery,
  PersonaPart,
  PersonaRow,
  PersonaSaved,
  PersonaSortKey,
  PersonaTypeGroup,
  ResourceCode,
  ResourceImageSlot,
  ResourcePriceType,
  ResourceReviewOutcome,
  ResourceSortOrder,
  ResourceStatus,
  ResourcesConsts
}

export interface ResourcesContextView {
  readonly selfTestEnabled: boolean
  readonly comboMinPrice: number
  readonly newPriceRankSwitch: boolean
  /** 排队过长的提示，含占位符 {{queue_length}}。 */
  readonly queueTooLong: string
  readonly emeraldClosed: boolean
  readonly user: ResourcesUser
  readonly consts: ResourcesConsts
}

export interface ComboUnionView {
  readonly serverStatus: number
  readonly step: number
  readonly members: readonly ComboMember[]
  readonly shareToken: string
  readonly shareTokenExpireAt: number | null
  /** 网页端的邀请链接：编辑页地址 + ?inviteToken=。 */
  readonly inviteLink: string
}

/** 详情为主进程按编辑器白名单清洗后的富文本。 */
export type ComboDetailView = Omit<ComboDetail, 'union'> & {
  readonly union: ComboUnionView | null
}

/** 界面提交的整合包表单；详情为富文本，图片与视频只有地址，主进程按地址补上新上传文件的凭证。 */
export interface ComboFormInput {
  readonly name: string
  readonly defaultDiscount: number
  readonly timeLimitDiscounts: readonly {
    readonly percent: number
    readonly beginAt: number
    readonly endAt: number
  }[]
  readonly items: readonly { readonly id: string; readonly core: boolean }[]
  readonly infoHtml: string
  readonly updateSummary: string
  readonly images: readonly Omit<ComboImageInput, 'voucher'>[]
  readonly video: ComboVideo | null
  readonly weakOffline: boolean
  readonly weakOfflineReason: string
}

export interface ComboCoreInfoView {
  readonly infoHtml: string
  readonly images: readonly ComboImage[]
}

export interface ComboActRequest {
  readonly id: string
  readonly action: ComboAction
  readonly reason?: string
  readonly appointAt?: number | null
}

export type GoodsDetailView = GoodsDetail

export interface GoodsFormInput {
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
  readonly cover: GoodsUploadInput | null
  readonly sliders: readonly (GoodsUploadInput | null)[]
}

/** 本次新上传的商品图片：上传后的地址加槽位标题，主进程按地址换成上传凭证。 */
export interface GoodsUploadInput {
  readonly url: string
  readonly title: string
}

/** 分类编辑的结果：id 为 null 的是新增分类，顺序即排序。 */
export interface GroupDraft {
  readonly id: string | null
  readonly name: string
}

/** 描述为主进程按编辑器白名单清洗后的富文本。 */
export type PersonaDetailView = PersonaDetail

export type PersonaFormInput = Omit<PersonaDetailView, 'id'>

/** 上传后的图片：地址可以直接预览，保存时主进程按地址找到上传凭证。 */
export interface ResourceUploadedImage {
  readonly url: string
  readonly fileName: string
  readonly size: number
}

export interface ResourceUploadedVideo {
  readonly url: string
  readonly fileName: string
  readonly size: number
}
