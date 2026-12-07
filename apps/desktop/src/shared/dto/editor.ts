/** 手机版组件新建与编辑的视图类型；平台 HTML 已在主进程转成纯文本或段落块。 */
import type {
  BodyTypeId,
  EditorConsts,
  EditorDetail,
  EditorDiscount,
  EditorLobby,
  EditorUser,
  PriceRank,
  QueueOutcome
} from '@workbench/nemc-api'

export type {
  BodyTypeId,
  ChannelSlot,
  EditorDiscount,
  EditorUser,
  NamedOption,
  PriceRank,
  QueueOutcome,
  SubTypeConfig
} from '@workbench/nemc-api'
export type { PackageCategory } from '../editor-package'

/** 运营配置中的说明文字（纯文本）。 */
export interface EditorTexts {
  readonly queueTooLong: string
}

interface JointActivityView {
  readonly name: string
  readonly show: string
  readonly tags: readonly { readonly value: string; readonly label: string }[]
}

export interface EditorContextView {
  /** 演示账号可以在页面上切换新旧两版表单。 */
  readonly demo: boolean
  readonly user: EditorUser
  readonly consts: EditorConsts
  readonly texts: EditorTexts
  readonly priceRankSwitch: boolean
  readonly priceRanks: readonly PriceRank[]
  readonly emeraldOpen: boolean
  readonly collectionSwitch: boolean
  readonly modApiOptions: readonly { readonly version: string; readonly label: string }[]
  readonly modVersion: {
    readonly defaultVersion: string
    readonly releaseVersion: string
    /** 毫秒；未配置时为 null。 */
    readonly releaseAt: number | null
    /** 占位符已替换的提示。 */
    readonly notification: string
  }
  readonly tagLibrary: readonly string[]
  readonly joint: readonly JointActivityView[]
  /** 联机大厅能否开启成就功能；读取失败按没有权限处理。 */
  readonly achievementPermission: boolean
}

/**
 * 富文本：Quill 输出的 HTML。界面只通过编辑器展示（编辑器只保留支持的格式），
 * 保存时主进程按白名单校验，图片只能是原有的或本次上传的。
 */
export type RichHtml = string

/** 已保存的文件：url 只在可以预览时非空。 */
export interface MediaView {
  readonly present: boolean
  readonly url: string
}

/** 联机大厅专属项；成就页面图片只保留可以显示的地址。 */
interface LobbyView extends Omit<EditorLobby, 'achievementBackgroundUrl'> {
  readonly achievementBackground: MediaView
}

export interface EditorItemView extends Omit<
  EditorDetail,
  'infoHtml' | 'proofUrl' | 'channels' | 'videoUrl' | 'videoCoverUrl' | 'bannerUrl' | 'lobby'
> {
  readonly lobby: LobbyView
  readonly info: RichHtml
  readonly proof: MediaView
  readonly channels: readonly { readonly id: number; readonly media: MediaView }[]
  readonly video: MediaView
  readonly cover: MediaView
  readonly banner: MediaView
}

export interface EditorUpload {
  readonly uploadId: string
  readonly fileName: string
  readonly size: number
  /** 图片的预览地址；其他文件为空。 */
  readonly previewUrl: string
}

/** 由本地项目打包后上传的资源包；planId 为新建组件时的 UUID 设置，关联项目时交回。 */
export interface ProjectPackageUpload extends EditorUpload {
  readonly planId: string | null
}

export type VideoProblem = 'duration' | 'ratio' | 'codec' | 'read'

export type VideoUploadResult =
  | { readonly status: 'uploaded'; readonly upload: EditorUpload }
  | {
      readonly status: 'rejected'
      readonly problem: VideoProblem
      readonly width: number
      readonly height: number
    }

/** achievement 为联机大厅的成就配置包（zip，3MB）。 */
export type EditorFileKind = 'proof' | 'rich' | 'package' | 'achievement'

/** 保留原文件、换成新上传的文件，或移除（null）。 */
export type MediaRef =
  { readonly kind: 'keep' } | { readonly kind: 'upload'; readonly uploadId: string } | null

export type ResourceRef =
  | { readonly kind: 'keep'; readonly id: string; readonly addVersion: boolean }
  | { readonly kind: 'upload'; readonly uploadId: string; readonly addVersion: boolean }

interface GuideDraft {
  readonly tempId: string
  readonly title: string
  readonly html: RichHtml
}

/** 联机大厅专属项的表单输入；players、tags 只在 haslobby（次类别带 lobby 或 is_sync）时有值。 */
export interface LobbyFormInput {
  readonly antiCheat: boolean
  readonly commercial: boolean
  /** is_sync：只在详情里原本已开启时显示；null 表示不显示。 */
  readonly sync: boolean | null
  /** 关闭为 false；没有成就权限时为 null（保留原值）。 */
  readonly achievement:
    { readonly config: ResourceRef; readonly background: MediaRef } | false | null
  readonly players: { readonly min: number; readonly max: number; readonly limit: number } | null
  readonly tags: readonly number[] | null
  readonly competitive: boolean
}

/** 表单输入；取值为 null 的字段表示界面没有显示，保存时保留原值。 */
export interface EditorFormInput {
  readonly variant: 'new' | 'legacy'
  readonly name: string
  readonly domainServer: boolean | null
  readonly removeDomainReason: string
  readonly collection: { readonly id: number; readonly name: string } | false | null
  readonly officialItem: boolean | null
  readonly original: boolean
  readonly proof: MediaRef
  readonly joint: { readonly name: string; readonly tags: readonly string[] } | false | null
  readonly tags: readonly string[] | null
  readonly prerequisiteId: string | null
  readonly activityDesc: string
  readonly syncPc: boolean | null
  readonly priceType: string
  readonly price: number
  readonly priceRank: number
  readonly channelPrice: { readonly price: number; readonly rank: number } | null
  readonly discounts: readonly EditorDiscount[]
  /** null 表示详情未改动，保留平台原文。 */
  readonly info: RichHtml | null
  readonly guides: readonly GuideDraft[]
  readonly updateSummary: string
  readonly weakOffline: { readonly enabled: boolean; readonly reason: string } | null
  readonly priType: number
  readonly subType: number | null
  readonly modSecondType: number | null
  readonly effects: { readonly pri: number; readonly sub: number } | null
  readonly labels: readonly number[]
  readonly rarity: number | null
  readonly playPlan: { readonly months: number } | false | null
  readonly ea: boolean | null
  readonly mountCall: boolean | null
  readonly modVersion: string | null
  readonly bodyType: BodyTypeId | null
  readonly lobby: LobbyFormInput | null
  readonly resources: readonly ResourceRef[]
  /** 键为槽位 ID。 */
  readonly channels: Readonly<Record<string, MediaRef>>
  readonly banner: MediaRef
  readonly video: { readonly video: MediaRef; readonly cover: MediaRef } | null
}

export interface EditorSaveRequest {
  /** null 表示新建。 */
  readonly itemId: string | null
  readonly form: EditorFormInput
  /** 保存为 true；提交审核不带该字段（null）。 */
  readonly checkApply: boolean | null
}

export interface EditorSaveOutcome extends QueueOutcome {
  readonly itemId: string
}

export interface ApplyReviewRequest {
  readonly itemId: string
  readonly text: string
  readonly conflict: { readonly notify: number; readonly scopes: readonly number[] } | null
  readonly checkApply: boolean
}

export interface GuideView {
  readonly title: string
  readonly html: RichHtml
}
