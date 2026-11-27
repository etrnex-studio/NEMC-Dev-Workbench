import { mapOk, type Result } from '@workbench/shared'
import {
  commentReply,
  feedbackReply,
  getCommentsList,
  getFeedbackList,
  getFeedbackLogFile,
  getRefundList,
  getUserInfo
} from '../../endpoints/endpoints.gen'
import type { Page } from '../../mapping/read'
import type { DownloadedFile, Transport } from '../../transport/transport'
import type {
  PlayerCommentQuery,
  CommunityExport,
  PlayerFeedbackQuery,
  PlayerComment,
  PlayerFeedback,
  RefundRecordQuery,
  RefundRecord
} from './community.types'
import {
  toCommentPage,
  toCommentParams,
  toExportParams,
  toFeedbackPage,
  toFeedbackParams,
  toLogUrl,
  toRefundPage,
  toRefundParams,
  toTechTest
} from './feedback.mapper'

/** 玩家反馈管理：反馈、退款备注与评论三个列表及其回复。 */
export interface FeedbackApi {
  feedbackList(query: PlayerFeedbackQuery): Promise<Result<Page<PlayerFeedback>>>
  refundList(query: RefundRecordQuery): Promise<Result<Page<RefundRecord>>>
  commentList(query: PlayerCommentQuery): Promise<Result<Page<PlayerComment>>>
  /** 当前筛选加 export=true 下载导出文件。 */
  exportList(request: CommunityExport): Promise<Result<DownloadedFile>>
  /** 是否显示“先锋服测试”服务器筛选。 */
  techServerVisible(): Promise<Result<boolean>>
  /** 回复玩家反馈：以邮件发给玩家，不能撤回。 */
  replyFeedback(id: string, content: string): Promise<Result<null>>
  /** 回复评论：只能回复一次，游戏内会提醒玩家。 */
  replyComment(id: string, content: string): Promise<Result<null>>
  /** 让平台打包玩家日志；返回空串表示正在打包。评论的日志也走这个接口。 */
  requestLog(id: string): Promise<Result<string>>
}

const map = <T, U>(result: Result<T>, fn: (value: T) => U): Result<U> => mapOk(result, (v) => fn(v))

const EXPORT_PATH = {
  feedback: getFeedbackList,
  refund: getRefundList,
  comment: getCommentsList
} as const

export function createFeedbackApi(transport: Transport): FeedbackApi {
  type Query = Record<string, string | number | boolean | undefined>
  const get = (path: string, query?: Query) => transport.request({ method: 'GET', path, query })
  const put = (path: string, body?: unknown) => transport.request({ method: 'PUT', path, body })
  return {
    feedbackList: async (q) =>
      map(await get(getFeedbackList.path(), toFeedbackParams(q)), toFeedbackPage),
    refundList: async (q) => map(await get(getRefundList.path(), toRefundParams(q)), toRefundPage),
    commentList: async (q) =>
      map(await get(getCommentsList.path(), toCommentParams(q)), toCommentPage),
    exportList: (request) =>
      transport.download({
        path: EXPORT_PATH[request.kind].path(),
        query: toExportParams(request, Date.now())
      }),
    techServerVisible: async () => map(await get(getUserInfo.path()), toTechTest),
    replyFeedback: async (id, content) =>
      map(await put(feedbackReply.path(id), { content }), () => null),
    replyComment: async (id, content) =>
      map(await put(commentReply.path(id), { content }), () => null),
    requestLog: async (id) => map(await put(getFeedbackLogFile.path(id)), toLogUrl)
  }
}
