/** 玩家反馈、系统消息、问题与反馈中心、广场的 IPC 契约与通道白名单。 */
import type {
  PlayerCommentQuery,
  CommunityBadges,
  CommunityExport,
  DevFeedbackForm,
  FaqCategoryView,
  FeedbackContext,
  FeedbackHistoryView,
  PlayerFeedbackQuery,
  LogRequestResult,
  MailCounts,
  MailDetailView,
  MailPage,
  MailQuery,
  NewsView,
  Page,
  PlayerComment,
  PlayerFeedback,
  RefundRecordQuery,
  RefundRecord,
  SquareView
} from '../../dto/community'

export interface CommunityContract {
  'community:feedback-context': { request: null; response: FeedbackContext }
  'community:feedback-list': { request: PlayerFeedbackQuery; response: Page<PlayerFeedback> }
  'community:refund-list': { request: RefundRecordQuery; response: Page<RefundRecord> }
  'community:comment-list': { request: PlayerCommentQuery; response: Page<PlayerComment> }
  /** 按当前筛选导出，经系统对话框保存。 */
  'community:export': { request: CommunityExport; response: { path: string } }
  'community:feedback-reply': { request: { id: string; content: string }; response: null }
  'community:comment-reply': { request: { id: string; content: string }; response: null }
  /** 让平台打包玩家日志（写操作，只在用户点击时调用）。 */
  'community:request-log': { request: { id: string }; response: LogRequestResult }
  'community:mail-list': { request: MailQuery; response: MailPage }
  'community:mail-counts': { request: null; response: MailCounts }
  /** 打开邮件详情；平台可能在此时置为已读，只在用户选中邮件时调用。 */
  'community:mail-detail': { request: { id: string }; response: MailDetailView }
  /** ids 为空数组时全部标为已读。 */
  'community:mail-read': { request: { ids: string[] }; response: null }
  'community:mail-delete': { request: { ids: string[] }; response: null }
  'community:faq': { request: null; response: FaqCategoryView[] }
  /** 提交开发者问题反馈，返回反馈编号。 */
  'community:support-submit': { request: DevFeedbackForm; response: { feedbackId: string } }
  'community:support-continue': { request: { feedbackId: string; desc: string }; response: null }
  'community:support-history': { request: { feedbackId: string }; response: FeedbackHistoryView[] }
  /** 首页（广场）：显示开关、轮播、弹窗广告、最新数据与配置文案。 */
  'community:square': { request: null; response: SquareView }
  /** 首页（广场）：新闻资讯，已按“至少 5 条才显示”等规则处理。 */
  'community:news': { request: null; response: NewsView }
  /** 侧栏与顶栏的提醒：未读消息数与子菜单红点。 */
  'community:badges': { request: null; response: CommunityBadges }
}

export const COMMUNITY_CHANNELS = [
  'community:feedback-context',
  'community:feedback-list',
  'community:refund-list',
  'community:comment-list',
  'community:export',
  'community:feedback-reply',
  'community:comment-reply',
  'community:request-log',
  'community:mail-list',
  'community:mail-counts',
  'community:mail-detail',
  'community:mail-read',
  'community:mail-delete',
  'community:faq',
  'community:support-submit',
  'community:support-continue',
  'community:support-history',
  'community:square',
  'community:news',
  'community:badges'
] as const satisfies readonly (keyof CommunityContract)[]
