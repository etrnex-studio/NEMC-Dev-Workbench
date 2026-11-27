/** 整合包、联机大厅商品与个性化皮肤共用的语义类型。 */

/** 平台资源状态码；未识别的状态为 unknown。 */
export type ResourceStatus =
  | 'online'
  | 'accept'
  | 'reject'
  | 'reviewing'
  | 'preparing'
  | 'init'
  | 'self_test'
  | 'self_test_prepare'
  | 'online_preparing'
  | 'appoint_online'
  | 'submitted'
  | 'unknown'

export type ResourceSortOrder = 'ASC' | 'DESC'

export interface ResourceSort<K extends string> {
  readonly key: K
  readonly order: ResourceSortOrder
}

/** mc_consts 中带编号与名称的选项。 */
export interface ResourceCode {
  readonly id: number
  readonly title: string
}

/** 定价类型：每种带价格下限、上限与步长。 */
export interface ResourcePriceType {
  readonly id: string
  readonly title: string
  readonly min: number
  readonly max: number
  readonly step: number
}

/** 手机版图片槽位（mc_consts.channel.pe）。 */
export interface ResourceImageSlot {
  readonly id: number
  readonly title: string
  readonly width: number
  readonly height: number
  readonly required: boolean
  readonly version: string
}

/** 个性化子部件：一级类别及其二级类别。 */
export interface PersonaTypeGroup {
  readonly id: number
  readonly title: string
  readonly subTypes: readonly ResourceCode[]
}

/** 提审的结果：平台排队过长时要求确认后以 confirmQueue=true 重发。 */
export interface ResourceReviewOutcome {
  readonly needConfirm: boolean
  readonly queueLength: number
}

/** 各页用到的运营配置；文本字段保留平台 HTML，由调用方转换。 */
export interface ResourcesSettings {
  /** 整合包列表顶部说明，{{combo_instruction_link}} 已替换为链接。 */
  readonly comboIntroHtml: string
  readonly selfTestEnabled: boolean
  /** 整合包折后价下限（钻石）。 */
  readonly comboMinPrice: number
  readonly comboDiscountTipHtml: string
  readonly comboPackTypeTipHtml: string
  readonly newPriceRankSwitch: boolean
  /** 加急说明，含占位符 {remain_urgent_count}。 */
  readonly urgentTipHtml: string
  readonly updateSummaryTipHtml: string
  readonly editImageTipHtml: string
  readonly uploadVideoTipHtml: string
  readonly weakOfflineTipHtml: string
  readonly videoDescHtml: string
  /** 提审排队过长的提示，含占位符 {{queue_length}}。 */
  readonly queueTooLongHtml: string
  /** 已关闭绿宝石：旧的绿宝石定价可以修改。 */
  readonly emeraldClosed: boolean
}

/** users/me 中这些页面需要的字段；不含任何人身信息与银行卡信息。 */
export interface ResourcesUser {
  readonly nickname: string
  readonly official: boolean
  readonly exemptWeakOfflineRemain: number
  readonly remainUrgentCount: number
  /** 为真时，上架后 72 小时内提审要先确认“重复提审”。 */
  readonly unlimitReviewLimit: boolean
  readonly canSetConflictNotify: boolean
}

export interface ResourcesConsts {
  readonly peTypes: readonly ResourceCode[]
  readonly priceTypes: readonly ResourcePriceType[]
  /** 图片槽位，已去掉 7 号槽。 */
  readonly peChannels: readonly ResourceImageSlot[]
  /** 个性化皮肤的图片槽位编号；没有配置时为 null（使用全部槽位）。 */
  readonly personaChannelIds: readonly number[] | null
  readonly chargeTypes: readonly string[]
  readonly rarities: readonly ResourceCode[]
  readonly personaTypes: readonly PersonaTypeGroup[]
}

export interface ResourcesContext {
  readonly settings: ResourcesSettings
  readonly user: ResourcesUser
  readonly consts: ResourcesConsts
}
