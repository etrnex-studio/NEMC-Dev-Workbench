/** 手机版组件新建与编辑的语义类型；字段含义见 docs/internal/platform/features/components.md §4.7。 */
import type { FileVoucher } from '../../files/filepicker'

/** users/me 中编辑页用到的开关；不含人身信息，是否绑卡只保留布尔值。 */
export interface EditorUser {
  /** 为真时使用新版分区表单，否则使用旧版单页表单。 */
  readonly canSyncPc: boolean
  readonly official: boolean
  /** 新版提审前的重复提审检查只看这个字段，不看 official。 */
  readonly isOfficial: boolean
  readonly cardBound: boolean
  /** 统一实名且审核未通过：新建组件只能定价为免费。 */
  readonly realnamePending: boolean
  readonly prerequisiteSwitch: boolean
  readonly skinForbidden: boolean
  readonly eaEnabled: boolean
  readonly eaCooldownDays: number
  /** 先行版冷却结束时间（毫秒）；不在冷却中为 null。 */
  readonly eaCooldownUntil: number | null
  /** 为真时不显示模组标签。 */
  readonly tagLimited: boolean
  readonly canSetOfficialItem: boolean
  readonly canOfficeChannel: boolean
  readonly usePriceRank: boolean
  readonly canSetConflictNotify: boolean
  readonly canSetDlc: boolean
  /** 为真时旧版提审前检查上架 3 天内的重复提审（字段语义与命名相反，照网页端）。 */
  readonly unlimitReviewLimit: boolean
  readonly canSetAiCommands: boolean
  /** 账号类型为 other_individual：畅玩计划协议取 _1，否则取 _2。 */
  readonly individual: boolean
}

export interface NamedOption {
  readonly id: number
  readonly title: string
}

/** 皮肤体型 ID：平台常量可能下发字符串或整数，原样保留原始类型。 */
export type BodyTypeId = string | number

export interface BodyTypeOption {
  readonly id: BodyTypeId
  readonly title: string
}

export interface ImageSize {
  readonly width: number
  readonly height: number
}

/** 次类别配置；资源包相关字段的含义见 docs/internal/platform/features/components.md §4.9.2。 */
export interface SubTypeConfig extends NamedOption {
  readonly vipOnly: boolean
  readonly modVersion: boolean
  /** 未配置时为 null，按允许上传视频处理。 */
  readonly video: boolean | null
  readonly isEffect: boolean
  /** filepicker 类型；false 表示不显示资源包（fp_type 键存在且为假值），null 表示缺省 zip_package。 */
  readonly fpType: string | false | null
  /** 平台下发的格式原文（以 | 分隔），缺省 zip；只用于显示。 */
  readonly fileType: string
  /** 允许的扩展名：小写、不带点，缺省 ["zip"]。 */
  readonly fileTypes: readonly string[]
  /** 图片包的宽高限制：固定尺寸（符合其一即可）、小于、大于；未配置为空列表或 null。 */
  readonly eqSize: readonly ImageSize[]
  readonly ltSize: ImageSize | null
  readonly gtSize: ImageSize | null
  /** 皮肤等次类别下发的体型选项；空数组表示该次类别不需要选择体型。 */
  readonly bodyTypes: readonly BodyTypeOption[]
  /** 联机大厅用的地图类别（联机大厅找不到次类别时改查地图，查到的带此标记）。 */
  readonly lobby: boolean
}

export interface ChannelSlot {
  readonly id: number
  /** 平台下发的槽位标题，原样显示。 */
  readonly title: string
  readonly width: number
  readonly height: number
  readonly required: boolean
  readonly version: number
  /** 平台尚未启用的槽位（迭代图标）：网页端在标题后标注“暂未启用”。 */
  readonly notEnabled: boolean
}

export interface EditorConsts {
  readonly priTypes: readonly NamedOption[]
  /** 键为主类别 ID。 */
  readonly subTypes: Readonly<Record<string, readonly SubTypeConfig[]>>
  readonly modSecondTypes: readonly NamedOption[]
  /** “我的山头”专区追加的次类别(新)。 */
  readonly realmsOnlyTypes: readonly NamedOption[]
  readonly playLabels: readonly NamedOption[]
  readonly themeLabels: readonly NamedOption[]
  readonly channels: readonly ChannelSlot[]
  /** 键为子类别 ID，值为该子类别使用的槽位 ID（按顺序）。 */
  readonly specialChannels: Readonly<Record<string, readonly number[]>>
  readonly priceTypes: readonly { readonly id: string; readonly title: string }[]
  readonly rarities: readonly NamedOption[]
  readonly modVersions: readonly string[]
  readonly priEffects: readonly NamedOption[]
  readonly subEffects: Readonly<Record<string, readonly NamedOption[]>>
  readonly chargeTypes: readonly string[]
  /** 联机大厅专区分类。 */
  readonly lobbyTags: readonly NamedOption[]
  /** 专区分类最多可选的项数（缺省 2）。 */
  readonly itemTagLimit: number
}

export interface PriceRank {
  readonly price: number
  readonly canDiscount: boolean
  readonly minDiscount: number
}

/** 编辑页用到的运营配置；HTML 原样保留，由调用方转换。 */
export interface EditorSettings {
  readonly queueTooLongNotify: string
  readonly originalWorksHtml: string
  readonly updateSummaryHtml: string
  readonly lobbyDescHtml: string
  /** modAPI 版本与显示文字。 */
  readonly modApiOptions: readonly { readonly version: string; readonly label: string }[]
  readonly modApiTip: { readonly desc1: string; readonly link: string; readonly desc2: string }
  readonly editImgTip: string
  readonly bannerPicTip: string
  readonly uploadVideoTip: string
  readonly mountCallTip: string
  readonly uploadInstructionHtml: string
  readonly bannerInstructionHtml: string
  readonly videoDescHtml: string
  readonly priceRankSwitch: boolean
  readonly priceRanks: readonly PriceRank[]
  readonly priceTopInstructionHtml: string
  readonly priceTopPointInstructionHtml: string
  readonly priceDiscountInstructionHtml: string
  /** emerald_close_setting.enabled 为 "1"：存量绿宝石组件可以改为钻石。 */
  readonly emeraldOpen: boolean
  readonly collectionSwitch: boolean
  readonly modVersionDefault: string
  readonly modVersionRelease: string
  /** 毫秒；未配置时为 null。 */
  readonly modVersionReleaseAt: number | null
  readonly modVersionSubmitAllowAt: number | null
  /** 含 {{release_version}} 等占位符的原文。 */
  readonly modVersionNotification: string
}

export interface JointActivity {
  readonly name: string
  readonly show: string
  readonly instructionHtml: string
  readonly tags: readonly { readonly value: string; readonly label: string }[]
}

export interface EditorResource {
  readonly id: string
  readonly name: string
  readonly addVersion: boolean
}

export interface EditorDiscount {
  readonly discount: number
  readonly vipDiscount: number | null
  readonly channelDiscount: number | null
  readonly channelVipDiscount: number | null
  /** 毫秒。 */
  readonly beginAt: number
  readonly endAt: number
}

export interface EditorGuide {
  readonly id: string
  readonly status: string
  readonly title: string
}

export interface EditorDetail {
  readonly itemId: string
  readonly name: string
  readonly version: string
  readonly normalNumber: string
  readonly vanityNumber: string
  readonly status: string
  /** 毫秒；没有上过架为 null。 */
  readonly onlineTime: number | null
  readonly priType: number | null
  readonly subType: number | null
  readonly modSecondType: number | null
  readonly bodyType: BodyTypeId | null
  readonly priEffect: number | null
  readonly subEffect: number | null
  readonly labels: readonly number[]
  readonly rarity: number | null
  readonly original: boolean
  readonly proofUrl: string
  readonly priceType: string
  readonly price: number
  readonly priceRank: number
  readonly channelPrice: number
  readonly channelPriceRank: number
  readonly discounts: readonly EditorDiscount[]
  readonly discountActivityStatus: string
  readonly activityDesc: string
  readonly infoHtml: string
  readonly updateSummary: string
  readonly resources: readonly EditorResource[]
  readonly channels: readonly { readonly id: number; readonly url: string }[]
  readonly videoUrl: string
  readonly videoCoverUrl: string
  readonly bannerUrl: string
  readonly tags: readonly string[]
  readonly prerequisite: { readonly id: string; readonly name: string } | null
  readonly playPlan: boolean
  readonly playPlanMonths: number | null
  readonly playPlanExpireAt: number | null
  readonly domainServer: boolean
  readonly collectionId: number
  readonly collectionName: string
  readonly officialItem: boolean
  /** 空串表示从未设置。 */
  readonly jointActivity: boolean | null
  readonly jointName: string
  readonly jointTags: readonly string[]
  readonly weakOffline: boolean
  readonly weakOfflineReason: string
  readonly syncPc: boolean
  /** is_sync：地图同时上架联机大厅，或联机大厅同时上架资源中心地图；资源包只收 zip。 */
  readonly lobbySync: boolean
  readonly ea: boolean
  readonly demoId: string
  readonly mountCall: boolean | null
  readonly modVersion: string
  readonly lobby: EditorLobby
  readonly guides: readonly EditorGuide[]
  readonly vipOnly: boolean
  readonly mainCity: boolean
}

/** 联机大厅专属项（主类别 6，以及同步了联机大厅的地图）。 */
export interface EditorLobby {
  readonly antiCheat: boolean
  readonly commercial: boolean
  readonly achievement: boolean
  /** 成就配置包（最多 1 个）。 */
  readonly achievementConfig: EditorResource | null
  readonly achievementBackgroundUrl: string
  readonly minNum: number
  readonly maxNum: number
  readonly forceMaxNum: number
  readonly tags: readonly number[]
  readonly competitive: boolean
}

export type EditorVoucher = FileVoucher

/** 保留原值、换成新上传的文件，或移除。 */
export type MediaInput =
  | { readonly kind: 'keep' }
  | { readonly kind: 'upload'; readonly voucher: EditorVoucher; readonly size: number }
  | null

export type ResourceInput =
  | { readonly kind: 'keep'; readonly id: string; readonly addVersion: boolean }
  | {
      readonly kind: 'upload'
      readonly voucher: EditorVoucher
      readonly name: string
      readonly addVersion: boolean
    }

export interface GuideDraftInput {
  readonly tempId: string
  readonly title: string
  readonly contentHtml: string
}

/**
 * 表单的语义输入；未列出的字段保留详情中的原值。
 * 取值为 null 的字段表示界面没有显示，同样保留原值。
 */
export interface EditorSaveInput {
  readonly variant: 'new' | 'legacy'
  /** 旧版取 mc_consts.charge_type.pe[0]，新版固定 worlds。 */
  readonly chargeType: string
  /** 没有权限时不提交关联模组与魔法指令。 */
  readonly permissions: { readonly dlc: boolean; readonly aiCommands: boolean }
  readonly name: string
  readonly domainServer: boolean | null
  readonly removeDomainReason: string
  readonly collection: { readonly id: number; readonly name: string } | false | null
  readonly officialItem: boolean | null
  readonly original: boolean
  readonly proof: MediaInput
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
  /** null 表示未改动，保留原 HTML。 */
  readonly infoHtml: string | null
  readonly guides: readonly GuideDraftInput[]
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
  /** 皮肤体型；null 表示当前次类别无体型选项，提交时置空。 */
  readonly bodyType: BodyTypeId | null
  /** 联机大厅专属项；null 表示界面没有显示，保留原值。 */
  readonly lobby: LobbyInput | null
  readonly resources: readonly ResourceInput[]
  /** 键为槽位 ID。 */
  readonly channels: Readonly<Record<string, MediaInput>>
  readonly banner: MediaInput
  readonly video: { readonly video: MediaInput; readonly cover: MediaInput } | null
}

/** 联机大厅专属项的提交值；players、tags 只在 haslobby（次类别带 lobby 或 is_sync）时有值。 */
export interface LobbyInput {
  readonly antiCheat: boolean
  readonly commercial: boolean
  /** is_sync；null 表示不显示，保留原值。 */
  readonly sync: boolean | null
  /** 关闭成就为 false；没有成就权限时为 null（提交 0）。 */
  readonly achievement:
    { readonly config: ResourceInput; readonly background: MediaInput } | false | null
  readonly players: { readonly min: number; readonly max: number; readonly limit: number } | null
  readonly tags: readonly number[] | null
  readonly competitive: boolean
}

export interface SaveOutcome {
  readonly itemId: string
  readonly needCheckApply: boolean
  readonly queueLength: number
}

export interface ApplyReviewInput {
  readonly text: string
  /** 冲突检测：0 不接收，1 仅本账号，2 全平台；范围 0 表示全部。 */
  readonly conflict: { readonly notify: number; readonly scopes: readonly number[] } | null
  readonly checkApply: boolean
}

export interface QueueOutcome {
  readonly needCheckApply: boolean
  readonly queueLength: number
}
