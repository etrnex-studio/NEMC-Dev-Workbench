/** 玩家反馈、系统消息、问题与反馈中心、广场的视图模型；语义类型复用 nemc-api，只做 import type。 */
import type {
  CommunityDateRange,
  CommunityExport,
  CommunitySortOrder,
  MailAttachment,
  MailCounts,
  MailPage,
  MailQuery,
  MailSummary,
  MailType,
  Page,
  PlayerComment,
  PlayerCommentQuery,
  PlayerFeedback,
  PlayerFeedbackQuery,
  RefundRecord,
  RefundRecordQuery,
  SquareAnalysis,
  SquareMetric
} from '@workbench/nemc-api'

export type {
  CommunityDateRange,
  CommunityExport,
  CommunitySortOrder,
  MailCounts,
  MailPage,
  MailQuery,
  MailSummary,
  MailType,
  Page,
  PlayerComment,
  PlayerCommentQuery,
  PlayerFeedback,
  PlayerFeedbackQuery,
  RefundRecord,
  RefundRecordQuery,
  SquareMetric
}

/** 平台 HTML 在主进程转成的富文本：段落由文本片段组成，url 只在 https 链接上出现。 */
export interface RichSegment {
  readonly text: string
  readonly url?: string
}
export type RichText = readonly (readonly RichSegment[])[]

/** 玩家反馈管理三个子页共用的初始数据。 */
export interface FeedbackContext {
  /** 是否显示“服务器”筛选（只对参与先锋服测试的账号）。 */
  readonly techServer: boolean
}

/** 生成日志的结果；url 为空表示平台正在打包，稍后刷新列表。 */
export interface LogRequestResult {
  readonly url: string
}

export interface MailDetailView {
  readonly body: RichText
  readonly attachments: readonly MailAttachment[]
  /** 问题反馈类邮件的反馈编号；可以查看沟通记录或继续沟通。 */
  readonly feedbackId: string
  /** 正文里有“查看本次反馈所有沟通记录”的位置。 */
  readonly showHistory: boolean
  /** 正文里有“点此继续沟通回复”的位置。 */
  readonly showContinue: boolean
}

export interface FaqQuestionView {
  readonly id: string
  readonly title: string
  readonly body: RichText
}

export interface FaqCategoryView {
  readonly id: string
  readonly name: string
  readonly questions: readonly FaqQuestionView[]
}

export interface FeedbackHistoryView {
  readonly fromOfficial: boolean
  readonly title: string
  readonly body: RichText
  readonly createdAt: number | null
  readonly attachments: readonly MailAttachment[]
}

/** 功能类别：key 用于界面文本，value 是提交给平台的原文。 */
export interface DevFeedbackFunction {
  readonly key: string
  readonly value: string
}

const fn = (key: string, value: string): DevFeedbackFunction => ({ key, value })
const GENERAL = [
  fn('modsdk', 'Modsdk'),
  fn('apollo', 'Apollo'),
  fn('mcstudio', 'MCStudio'),
  fn('platform', '开发者平台'),
  fn('other', '其他功能')
]

/**
 * 开发者问题反馈的类型与功能类别（docs/internal/platform/features/feedback-messages.md §3.5）。
 * 信用分扣除申诉、不文明竞争反馈要求上传附件，工作台暂不支持附件，所以不在此列。
 */
export const DEV_FEEDBACK_TYPES = {
  suggestion: { value: '功能建议', functions: GENERAL },
  bug: { value: 'Bug反馈', functions: GENERAL },
  review: { value: '审核问题', functions: GENERAL },
  plagiarism: { value: '抄袭举报', functions: GENERAL },
  server: {
    value: '服务器问题',
    functions: [fn('serverBug', 'bug反馈'), fn('machine', '机器申请'), fn('settle', '入驻二审申请')]
  },
  email: { value: '开发者邮箱', functions: [fn('platform', '开发者平台')] },
  other: { value: '其他类型', functions: [fn('price', '价格反馈'), ...GENERAL] }
} as const satisfies Record<string, { value: string; functions: readonly DevFeedbackFunction[] }>

export type DevFeedbackType = keyof typeof DEV_FEEDBACK_TYPES

export interface DevFeedbackForm {
  readonly type: DevFeedbackType
  /** DEV_FEEDBACK_TYPES 中该类型的功能类别 key。 */
  readonly functionKey: string
  readonly desc: string
  /** 为空时平台默认联系开发者平台邮箱。 */
  readonly contact: string
}

/** 退款原因筛选：key 用于界面文本，value 是平台原文（网页端的值与文字相同）。 */
export const REFUND_REASONS = [
  { key: 'expectation', value: '模组内容不符合我的预期' },
  { key: 'bugs', value: '模组bug过多，影响正常使用' },
  { key: 'mismatch', value: '模组内容与宣传不符' },
  { key: 'mistake', value: '我不小心购买此模组' },
  { key: 'boring', value: '不好玩' },
  { key: 'difficulty', value: '模组游玩难度过高' },
  { key: 'performance', value: '我的设备未达到性能要求' },
  { key: 'other', value: '其他（请填写给开发者的备注）' }
] as const

/** 侧栏与顶栏的提醒（mailbox/unread/count 与 others/red-spots）。 */
export interface CommunityBadges {
  /** 未读系统消息数；网页端超过 99 显示“99+”，每 5 分钟轮询一次，关闭消息页时再刷新。 */
  readonly unreadMail: number
  /** “账号管理”子菜单与信用分标签：CREDIT_POINT_CONFIG_VERSION 与 CREDIT_POINT_PAGE_VIEW 都存在且不相等。 */
  readonly creditPoint: boolean
  /** “作品活动”子菜单：unread_pe_review_activity_count 大于 0。 */
  readonly reviewActivity: boolean
  /** “数据分析”子菜单：WISHLIST_ANALYSIS_TAB 等于 1。 */
  readonly wishlistAnalysis: boolean
}

/** 广场链接的去向，由主进程按网页端规则解析。 */
export type SquareTarget =
  /** https 外链，用 app:open-external 打开。 */
  | { readonly kind: 'external'; readonly url: string }
  /** 作品活动详情（链接含 module_activity=ID）；网页端先检查实名。 */
  | { readonly kind: 'activity'; readonly activityId: string }
  /** 网页端站内路径（# 之后的部分），需要映射到工作台页面；网页端先检查实名。 */
  | { readonly kind: 'internal'; readonly path: string }
  | { readonly kind: 'none' }

export interface SquareBannerView {
  /** 已过滤：只保留平台 CDN 的 https 图片或演示用 data:image。 */
  readonly image: string
  readonly target: SquareTarget
}

export interface SquareLink {
  readonly text: string
  readonly target: SquareTarget
}

export interface SquareView {
  /** square_show：为假时网页端去掉“广场”分组，进入广场会跳到作品管理。 */
  readonly visible: boolean
  /** data_analysis_show：为假时“数据与收益”只剩“收益管理”。 */
  readonly dataAnalysisVisible: boolean
  /** 活动轮播；为空时网页端显示“暂无活动，敬请期待”。 */
  readonly banners: readonly SquareBannerView[]
  /** 最新数据（截止昨日）。data_aggregation_show 为假时为 null：网页端照样显示四格，数值为“00”。 */
  readonly analysis: SquareAnalysis | null
}

export interface NewsView {
  /**
   * 已按网页端规则处理：平台返回的 count 不足 5 条时为空（显示“暂无新闻资讯”）；
   * data_aggregation_show 为真时去掉第 4、5 条（返回 5 条时剩 3 条）。
   */
  readonly items: readonly SquareLink[]
  /** 右上角“更多”（square_instruction.moreNews）；没有配置时为 null。 */
  readonly more: SquareLink | null
}
