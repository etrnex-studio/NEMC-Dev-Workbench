import type {
  CommunityExport,
  PlayerCommentQuery,
  PlayerFeedbackQuery,
  RefundRecordQuery
} from '../../../../shared/dto/community'
import { invoke } from '../../ipc/invoke'

/** 玩家反馈管理的 IPC 调用；组件只通过这里访问主进程。 */
export const feedbackApi = {
  context: () => invoke('community:feedback-context', null),
  feedbacks: (query: PlayerFeedbackQuery) => invoke('community:feedback-list', query),
  refunds: (query: RefundRecordQuery) => invoke('community:refund-list', query),
  comments: (query: PlayerCommentQuery) => invoke('community:comment-list', query),
  exportList: (request: CommunityExport) => invoke('community:export', request),
  replyFeedback: (id: string, content: string) =>
    invoke('community:feedback-reply', { id, content }),
  replyComment: (id: string, content: string) => invoke('community:comment-reply', { id, content }),
  requestLog: (id: string) => invoke('community:request-log', { id }),
  openExternal: (url: string) => invoke('app:open-external', { url })
}
