/** 玩家反馈、系统消息、问题反馈与广场的语义类型（字段来源见 docs/internal/platform/features/feedback-messages.md）。 */
import type { Page, PageQuery } from '../../mapping/read'

/** 日期区间，两端都是本地日期 YYYYMMDD。 */
export interface CommunityDateRange {
  readonly from: string
  readonly to: string
}

export type CommunitySortOrder = 'asc' | 'desc'

/** 玩家反馈筛选；types 为空表示所有类型，取值 0 故障、1 建议、2 侵权、3 其他、4 组件冲突、5 我的山头、6 性能。 */
export interface PlayerFeedbackQuery extends PageQuery {
  readonly keyword: string
  readonly types: readonly number[]
  /** 0 未回复、1 回复一次、2 回复两次；null 为所有。 */
  readonly replyCount: number | null
  readonly dateRange: CommunityDateRange | null
  /** 先锋服测试；false 为正式服。 */
  readonly techServer: boolean
  /** 按反馈日期排序；null 为平台默认顺序。 */
  readonly order: CommunitySortOrder | null
}

/** 组件冲突反馈的内容；types 取值 0 界面遮挡、1 内容缺失、2 功能互相影响、3 其他。 */
export interface FeedbackConflict {
  readonly types: readonly number[]
  readonly mods: readonly string[]
  readonly detail: string
}

export interface PlayerFeedback {
  readonly id: string
  readonly itemId: string
  readonly itemName: string
  readonly createdAt: number | null
  /** 平台返回的中文类型名，原样显示。 */
  readonly type: string
  readonly content: string
  /** 类型为“组件冲突”且内容能解析时才有。 */
  readonly conflict: FeedbackConflict | null
  readonly images: readonly string[]
  readonly nickname: string
  /** 已回复的内容；为空表示还没有回复。 */
  readonly reply: string
  /** 已再次回复或平台禁止回复时不能再回复。 */
  readonly replyClosed: boolean
  readonly hasLog: boolean
  /** 日志已打包时的下载地址；为空表示需要先生成。 */
  readonly logUrl: string
}

export interface RefundRecordQuery extends PageQuery {
  readonly keyword: string
  readonly platform: 'pe' | 'pc' | null
  /** 退款原因原文；null 为全部。 */
  readonly reason: string | null
  readonly dateRange: CommunityDateRange | null
}

export interface RefundRecord {
  readonly itemId: string
  readonly itemName: string
  /** 平台原样返回的平台名。 */
  readonly platform: string
  /** 8 位日期转成 YYYY-MM-DD；格式不符时原样保留。 */
  readonly refundDate: string
  readonly reason: string
  readonly remarks: string
  readonly nickname: string
}

/** 评论筛选；tags 为空表示不限，取值 0 默认、10 求助、20 评测、30 攻略、40 建议、50 讨论、60 冲突。 */
export interface PlayerCommentQuery extends PageQuery {
  readonly keyword: string
  readonly tags: readonly number[]
  readonly replied: boolean | null
  readonly dateRange: CommunityDateRange | null
  readonly order: CommunitySortOrder | null
}

export interface PlayerComment {
  readonly id: string
  readonly itemId: string
  readonly itemName: string
  readonly publishedAt: number | null
  /** 平台返回的评论类型，可能是中文名或数字代码。 */
  readonly tag: string
  readonly content: string
  /** 玩家打的星级 1–5（stars）；没有评分时为 null。 */
  readonly stars: number | null
  /** 开发者回复；评论只能回复一次。 */
  readonly reply: string
  readonly replied: boolean
  readonly nickname: string
  /** 评论玩家的 UID（uid），只在详情中显示。 */
  readonly playerUid: string
  readonly hasLog: boolean
  readonly logUrl: string
}

export type CommunityExport =
  | { readonly kind: 'feedback'; readonly query: PlayerFeedbackQuery }
  | { readonly kind: 'refund'; readonly query: RefundRecordQuery }
  | { readonly kind: 'comment'; readonly query: PlayerCommentQuery }

export type MailType =
  'issue_feedback' | 'system_notice' | 'review_notice' | 'important_notice' | 'income_notice'

export interface MailQuery extends PageQuery {
  readonly unreadOnly: boolean
  readonly type: MailType | null
  /** 标题搜索词；空串不发送。 */
  readonly title: string
}

export interface MailSummary {
  readonly id: string
  readonly title: string
  readonly time: number | null
  readonly read: boolean
  readonly type: MailType | 'other'
}

export interface MailTypeCount {
  readonly total: number
  readonly unread: number
}

export interface MailCounts {
  readonly total: number
  readonly unread: number
  readonly byType: Readonly<Record<MailType, MailTypeCount>>
}

export interface MailPage extends Page<MailSummary> {
  readonly counts: MailCounts
}

export interface MailAttachment {
  readonly name: string
  readonly url: string
}

/** 邮件正文是平台 HTML；标题与时间取自列表行。 */
export interface MailDetail {
  readonly html: string
  readonly attachments: readonly MailAttachment[]
  /** 问题反馈类邮件对应的反馈编号；没有时为空。 */
  readonly feedbackId: string
}

/** 侧栏红点（others/red-spots）。 */
export interface RedSpots {
  /** 信用分配置版本与已读版本都存在且不相等。 */
  readonly creditPoint: boolean
  /** 有未读的作品活动。 */
  readonly reviewActivity: boolean
  /** 数据分析的心愿单标签有新内容。 */
  readonly wishlistAnalysis: boolean
}

export interface SupportIssueQuestion {
  readonly id: string
  readonly titleHtml: string
  readonly contentHtml: string
}

export interface SupportIssueCategory {
  readonly id: string
  readonly name: string
  readonly questions: readonly SupportIssueQuestion[]
}

/** 开发者向官方提交的问题反馈；appeal 只用于两种申诉类型。 */
export interface DevFeedbackInput {
  readonly type: string
  readonly functionType: string
  readonly desc: string
  /** 为空时平台默认联系开发者平台邮箱。 */
  readonly contact: string
  readonly appeal?: DevFeedbackAppeal
}

export interface DevFeedbackAppeal {
  readonly developerId: string
  readonly nickname: string
  readonly moduleName: string
  /** 1 地图、2 add_ons、3 材质光影、4 皮肤、5 联机大厅、6 网络游戏。 */
  readonly moduleType: number
}

export interface DevFeedbackHistoryEntry {
  readonly fromOfficial: boolean
  readonly title: string
  readonly contentHtml: string
  readonly createdAt: number | null
  readonly attachments: readonly MailAttachment[]
}

/** 广场与侧栏的显示开关（data_analysis/is_show）。 */
export interface SquareVisibility {
  readonly square: boolean
  readonly dataAggregation: boolean
  readonly dataAnalysis: boolean
}

export interface SquareBanner {
  readonly image: string
  /** 平台的跳转目标：外链、站内 # 路径或 module_activity=ID。 */
  readonly target: string
}

export interface SquareContent {
  readonly banners: readonly SquareBanner[]
  readonly popups: readonly SquareBanner[]
}

export interface SquareNewsItem {
  readonly title: string
  readonly link: string
  /** 图标类名，可能为空。 */
  readonly icon: string
}

export interface SquareNews {
  readonly total: number
  readonly items: readonly SquareNewsItem[]
}

export type SquareTrend = 'up' | 'flat' | 'down'

export interface SquareMetric {
  readonly value: number
  readonly trend: SquareTrend
  /** 对照值：上月或 14 天日均。 */
  readonly reference: number
}

export interface SquareAnalysis {
  readonly monthDiamond: SquareMetric
  readonly dayDiamond: SquareMetric
  readonly monthDownload: SquareMetric
  readonly dayDownload: SquareMetric
}
