import { isOk, ok, type Result, mapOk } from '@workbench/shared'
import {
  continueFeedback,
  deleteMail,
  getFeedbackRecord,
  getMailDetail,
  getMailList,
  getMailNewCount,
  getNewIssues,
  getRedSpotCnt,
  postFeedBack,
  readMail,
  showNewIssues
} from '../../endpoints/endpoints.gen'
import { asRecord, readFlag, readNumber, readString } from '../../mapping/read'
import type { Transport } from '../../transport/transport'
import type {
  DevFeedbackInput,
  DevFeedbackHistoryEntry,
  SupportIssueCategory,
  MailCounts,
  MailDetail,
  MailPage,
  MailQuery,
  RedSpots
} from './community.types'
import {
  toDevFeedbackBody,
  toFeedbackHistory,
  toIssueCategories,
  toMailCounts,
  toMailDetail,
  toMailPage,
  toMailParams,
  toRedSpots
} from './mail.mapper'

/** 系统消息、侧栏红点，以及开发者向官方的问题反馈。 */
export interface MailApi {
  mails(query: MailQuery): Promise<Result<MailPage>>
  /** 各标签的总数与未读数：不带任何筛选的列表请求。 */
  mailCounts(): Promise<Result<MailCounts>>
  /** 打开邮件详情；平台可能在此时把邮件置为已读，所以不能预取。 */
  mailDetail(id: string): Promise<Result<MailDetail>>
  unreadMailCount(): Promise<Result<number>>
  /** ids 为 'all' 时全部标为已读。 */
  markMailsRead(ids: readonly string[] | 'all'): Promise<Result<null>>
  deleteMails(ids: readonly string[]): Promise<Result<null>>
  redSpots(): Promise<Result<RedSpots>>
  /** 常见问题；平台未启用新版时为空列表。 */
  issues(): Promise<Result<SupportIssueCategory[]>>
  /** 返回反馈编号。附件暂不支持，extra_list 固定为空。 */
  submitDevFeedback(input: DevFeedbackInput): Promise<Result<string>>
  continueDevFeedback(feedbackId: string, desc: string): Promise<Result<null>>
  feedbackHistory(feedbackId: string): Promise<Result<DevFeedbackHistoryEntry[]>>
}

const map = <T, U>(result: Result<T>, fn: (value: T) => U): Result<U> => mapOk(result, (v) => fn(v))

const toNull = (result: Result<unknown>): Result<null> => map(result, () => null)

export function createMailApi(transport: Transport): MailApi {
  type Query = Record<string, string | number | boolean | undefined>
  const get = (path: string, query?: Query) => transport.request({ method: 'GET', path, query })
  const send = (method: 'POST' | 'PUT', path: string, body: unknown) =>
    transport.request({ method, path, body })
  return {
    mails: async (q) =>
      map(await get(getMailList.path(), toMailParams(q)), (data) => toMailPage(data, q)),
    mailCounts: async () => map(await get(getMailList.path(), { start: 0, span: 1 }), toMailCounts),
    mailDetail: async (id) => map(await get(getMailDetail.path(id)), toMailDetail),
    unreadMailCount: async () =>
      map(await get(getMailNewCount.path()), (d) => readNumber(asRecord(d)['count'])),
    markMailsRead: async (ids) =>
      toNull(
        await send('POST', readMail.path(), {
          read_all: ids === 'all',
          mail_id_list: ids === 'all' ? [] : [...new Set(ids)]
        })
      ),
    deleteMails: async (ids) =>
      toNull(await send('POST', deleteMail.path(), { mail_id_list: [...new Set(ids)] })),
    redSpots: async () => map(await get(getRedSpotCnt.path()), toRedSpots),
    issues: async () => {
      const enabled = await get(showNewIssues.path())
      if (!isOk(enabled)) return enabled
      if (!readFlag(asRecord(enabled.value)['show_new_version'])) return ok([])
      return map(await get(getNewIssues.path()), toIssueCategories)
    },
    submitDevFeedback: async (input) =>
      map(await send('POST', postFeedBack.path(), toDevFeedbackBody(input)), (d) =>
        readString(asRecord(d)['feedback_id'])
      ),
    continueDevFeedback: async (id, desc) =>
      toNull(await send('PUT', continueFeedback.path(id), { desc, extra_list: [] })),
    feedbackHistory: async (id) => map(await get(getFeedbackRecord.path(id)), toFeedbackHistory)
  }
}
