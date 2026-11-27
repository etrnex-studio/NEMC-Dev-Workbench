import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../../ipc/router'
import type { WebappContext } from '../webapp.context'
import {
  commentQuerySchema,
  commentReplySchema,
  exportSchema,
  feedbackQuerySchema,
  feedbackReplySchema,
  idSchema,
  mailIdsSchema,
  mailQuerySchema,
  refundQuerySchema,
  supportContinueSchema,
  supportHistorySchema,
  supportSubmitSchema
} from './community.schema'
import {
  badges,
  exportList,
  faq,
  feedbackContext,
  feedbackList,
  mailDetail,
  requestLog,
  submitSupport,
  supportHistory
} from './community.service'
import { newsView, squareView } from './community.square'

function feedbackRoutes(ctx: WebappContext): AnyRoute[] {
  const { gate } = ctx
  return [
    defineRoute({
      channel: 'community:feedback-context',
      schema: z.null(),
      handle: () => gate.read(feedbackContext)
    }),
    defineRoute({
      channel: 'community:feedback-list',
      schema: feedbackQuerySchema,
      handle: (q) => gate.read((c) => feedbackList(c, q))
    }),
    defineRoute({
      channel: 'community:refund-list',
      schema: refundQuerySchema,
      handle: (q) => gate.read((c) => c.community.refundList(q))
    }),
    defineRoute({
      channel: 'community:comment-list',
      schema: commentQuerySchema,
      handle: (q) => gate.read((c) => c.community.commentList(q))
    }),
    defineRoute({
      channel: 'community:export',
      schema: exportSchema,
      handle: (request) => exportList(ctx, request)
    })
  ]
}

function replyRoutes({ gate }: WebappContext): AnyRoute[] {
  return [
    defineRoute({
      channel: 'community:feedback-reply',
      schema: feedbackReplySchema,
      handle: ({ id, content }) =>
        gate.write('feedbackReply', (c) => c.community.replyFeedback(id, content))
    }),
    defineRoute({
      channel: 'community:comment-reply',
      schema: commentReplySchema,
      handle: ({ id, content }) =>
        gate.write('commentReply', (c) => c.community.replyComment(id, content))
    }),
    defineRoute({
      channel: 'community:request-log',
      schema: idSchema,
      handle: ({ id }) => gate.write('getFeedbackLogFile', (c) => requestLog(c, id))
    })
  ]
}

function mailRoutes({ gate }: WebappContext): AnyRoute[] {
  return [
    defineRoute({
      channel: 'community:mail-list',
      schema: mailQuerySchema,
      handle: (q) => gate.read((c) => c.community.mails(q))
    }),
    defineRoute({
      channel: 'community:mail-counts',
      schema: z.null(),
      handle: () => gate.read((c) => c.community.mailCounts())
    }),
    defineRoute({
      channel: 'community:mail-detail',
      schema: idSchema,
      handle: ({ id }) => gate.read((c) => mailDetail(c, id))
    }),
    defineRoute({
      channel: 'community:mail-read',
      schema: mailIdsSchema,
      handle: ({ ids }) =>
        gate.write('readMail', (c) => c.community.markMailsRead(ids.length ? ids : 'all'))
    }),
    defineRoute({
      channel: 'community:mail-delete',
      schema: mailIdsSchema.refine((v) => v.ids.length > 0),
      handle: ({ ids }) => gate.write('deleteMail', (c) => c.community.deleteMails(ids))
    }),
    defineRoute({
      channel: 'community:badges',
      schema: z.null(),
      handle: () => gate.read(badges)
    })
  ]
}

function supportRoutes({ gate }: WebappContext): AnyRoute[] {
  return [
    defineRoute({
      channel: 'community:faq',
      schema: z.null(),
      handle: () => gate.read(faq)
    }),
    defineRoute({
      channel: 'community:support-submit',
      schema: supportSubmitSchema,
      handle: (form) => gate.write('postFeedBack', (c) => submitSupport(c, form))
    }),
    defineRoute({
      channel: 'community:support-continue',
      schema: supportContinueSchema,
      handle: ({ feedbackId, desc }) =>
        gate.write('continueFeedback', (c) => c.community.continueDevFeedback(feedbackId, desc))
    }),
    defineRoute({
      channel: 'community:support-history',
      schema: supportHistorySchema,
      handle: ({ feedbackId }) => gate.read((c) => supportHistory(c, feedbackId))
    })
  ]
}

function squareRoutes({ gate }: WebappContext): AnyRoute[] {
  return [
    defineRoute({
      channel: 'community:square',
      schema: z.null(),
      handle: () => gate.read(squareView)
    }),
    defineRoute({ channel: 'community:news', schema: z.null(), handle: () => gate.read(newsView) })
  ]
}

/** 玩家反馈、系统消息、问题与反馈中心、广场的 IPC 路由。 */
export function communityRoutes(ctx: WebappContext): AnyRoute[] {
  return [
    ...feedbackRoutes(ctx),
    ...replyRoutes(ctx),
    ...mailRoutes(ctx),
    ...supportRoutes(ctx),
    ...squareRoutes(ctx)
  ]
}
