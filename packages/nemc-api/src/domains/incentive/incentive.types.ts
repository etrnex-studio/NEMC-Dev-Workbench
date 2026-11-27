/** 活跃激励专区：激励活动中心、活动详情、激励历史（docs/internal/platform/features/incentive-coupons.md）。 */

/** 活动标签：1 即将开始、2 最新活动、3 我参与的、4 结算中、5 公示中、6 结算完成、7 往期活动。 */
export type IncentiveTag = 1 | 2 | 3 | 4 | 5 | 6 | 7

export interface IncentiveNotice {
  readonly text: string
  /** 点击公告打开的地址；可能为空。 */
  readonly url: string
}

export interface IncentiveBanner {
  readonly imageUrl: string
  readonly jumpTarget: string
}

export interface IncentiveZoneConfig {
  readonly notices: readonly IncentiveNotice[]
  /** 公告轮播间隔（秒）。 */
  readonly noticeIntervalSec: number
  readonly banners: readonly IncentiveBanner[]
  /** tag_visible 为 1 的标签，按 tag_weight 从大到小。 */
  readonly tags: readonly IncentiveTag[]
}

/** 激励账户：users/me 的本月激励金与激励计划协议标记。 */
export interface IncentiveAccount {
  readonly monthFund: number
  readonly agreementRequired: boolean
}

export interface IncentiveActivitySummary {
  readonly id: string
  readonly name: string
  readonly bannerUrl: string
  readonly joined: boolean
  readonly beginAt: number | null
  readonly endAt: number | null
  readonly tags: readonly IncentiveTag[]
  readonly introduceHtml: string
}

/** is_join：1 为自动参与，2 为报名参与；其他真值按报名参与处理。 */
export type IncentiveJoinState = 'none' | 'auto' | 'joined'

export interface IncentiveStep {
  readonly name: string
  /** 毫秒时间戳（平台此字段本身就是毫秒）。 */
  readonly at: number
}

export type IncentiveItemStatus = 'reviewing' | 'accept' | 'other'

export interface IncentiveSubmittedItem {
  readonly itemId: string
  readonly itemName: string
  readonly price: string
  readonly status: IncentiveItemStatus
}

export interface IncentiveActivityDetail {
  readonly id: string
  readonly name: string
  /** activity_type：2 为需要报名的活动，其余不显示报名按钮。 */
  readonly needsSignUp: boolean
  readonly beginAt: number | null
  readonly endAt: number | null
  readonly signUpBeginAt: number | null
  readonly signUpEndAt: number | null
  /** introduce_time 原值；网页端直接与毫秒时间比较，0 表示没有公示期。 */
  readonly introduceTime: number
  readonly rewardHtml: string
  readonly conditionHtml: string
  readonly introduceHtml: string
  readonly introduceExHtml: string
  readonly noticeHtml: string
  /** 按时间先后排序。 */
  readonly steps: readonly IncentiveStep[]
  readonly joinState: IncentiveJoinState
  readonly canJoin: boolean
  readonly needSubmitItem: boolean
  readonly submitTipsHtml: string
  /** 报名模组上限；0 表示不限，网页端此时不显示上限行。 */
  readonly submitMax: number
  readonly submitted: readonly IncentiveSubmittedItem[]
}

export interface IncentiveValidItem {
  readonly itemId: string
  readonly itemName: string
  readonly price: string
}

export interface IncentiveValidItemQuery {
  readonly start: number
  readonly span: number
  readonly itemId: string
  readonly itemName: string
}

/** 激励历史的结算状态：0 等待结算、1 结算中、2 已结算、3 结算异常。 */
export type IncentiveHistoryStatus = 0 | 1 | 2 | 3

export interface IncentiveHistoryRow {
  readonly month: string
  readonly source: string
  readonly amount: number
  readonly status: IncentiveHistoryStatus | null
}

/** 报名模组或取消报名；网页端每次请求只带其中一种。 */
export type IncentiveItemAction = 'add' | 'remove'
