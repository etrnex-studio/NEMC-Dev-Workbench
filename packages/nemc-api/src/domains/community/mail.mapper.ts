import {
  asArray,
  asRecord,
  readFlag,
  readNumber,
  readSeconds,
  readString,
  type Raw
} from '../../mapping/read'
import type {
  DevFeedbackInput,
  DevFeedbackHistoryEntry,
  SupportIssueCategory,
  MailAttachment,
  MailCounts,
  MailDetail,
  MailPage,
  MailQuery,
  MailSummary,
  MailType,
  RedSpots
} from './community.types'

const MAIL_TYPES: readonly MailType[] = [
  'issue_feedback',
  'system_notice',
  'review_notice',
  'important_notice',
  'income_notice'
]

export function toMailParams(q: MailQuery): Record<string, string | number | boolean | undefined> {
  return {
    start: q.start,
    span: q.span,
    have_read: q.unreadOnly ? false : undefined,
    mail_type: q.type ?? undefined,
    title: q.title.trim() || undefined
  }
}

/** 时间可能是秒级时间戳或日期字符串；不带时区的字符串按本地时间解释。 */
export function readMailTime(value: unknown): number | null {
  if (typeof value === 'number') return readSeconds(value)
  const text = readString(value).trim()
  if (!text) return null
  const ms = Date.parse(text.includes('T') ? text : text.replace(' ', 'T'))
  return Number.isNaN(ms) ? null : ms
}

const mailType = (value: unknown): MailType | 'other' => {
  const raw = readString(value)
  return MAIL_TYPES.find((t) => t === raw) ?? 'other'
}

function toMail(r: Raw): MailSummary {
  return {
    id: readString(r['_id']),
    title: readString(r['title']),
    time: readMailTime(r['time']),
    read: readFlag(r['have_read']),
    type: mailType(r['mail_type'])
  }
}

/** 问题反馈与公告有单独的计数字段，其余类型在 mail_counts / unread_mail_counts 中。 */
export function toMailCounts(data: unknown): MailCounts {
  const d = asRecord(data)
  const totals = asRecord(d['mail_counts'])
  const unread = asRecord(d['unread_mail_counts'])
  const byType = Object.fromEntries(
    MAIL_TYPES.map((t) => [t, { total: readNumber(totals[t]), unread: readNumber(unread[t]) }])
  ) as Record<MailType, { total: number; unread: number }>
  byType.issue_feedback = {
    total: readNumber(d['feedback_count']),
    unread: readNumber(d['feedback_unread_count'])
  }
  byType.system_notice = {
    total: readNumber(d['notice_count'], byType.system_notice.total),
    unread: byType.system_notice.unread
  }
  return { total: readNumber(d['count']), unread: readNumber(d['unread_count']), byType }
}

/**
 * 列表响应里的 count 等是全部邮件的分类统计，不随筛选变化；本次查询的总数按条件从分类计数取（与网页端一致）。
 * 按标题搜索时没有对应计数：不满一页说明已到末尾，满一页时总数多记一条，让界面继续加载。
 */
function queryTotal(counts: MailCounts, q: MailQuery, got: number): number {
  if (q.title.trim()) return q.start + got + (got >= q.span ? 1 : 0)
  if (q.type) return q.unreadOnly ? counts.byType[q.type].unread : counts.byType[q.type].total
  return q.unreadOnly ? counts.unread : counts.total
}

export function toMailPage(data: unknown, q: MailQuery): MailPage {
  const d = asRecord(data)
  const items = asArray(d['mail']).map((v) => toMail(asRecord(v)))
  const counts = toMailCounts(data)
  return { total: queryTotal(counts, q, items.length), items, counts }
}

function attachments(value: unknown): MailAttachment[] {
  return asArray(value)
    .map(asRecord)
    .map((f) => ({ name: readString(f['file_name']), url: readString(f['file_url']) }))
    .filter((f) => f.url)
}

export function toMailDetail(data: unknown): MailDetail {
  const d = asRecord(data)
  return {
    html: readString(d['detail']),
    attachments: attachments(d['extra_list']),
    feedbackId: readString(d['feedback_id'])
  }
}

export function toRedSpots(data: unknown): RedSpots {
  const d = asRecord(data)
  const version = readString(d['CREDIT_POINT_CONFIG_VERSION'])
  const viewed = readString(d['CREDIT_POINT_PAGE_VIEW'])
  return {
    creditPoint: version !== '' && viewed !== '' && version !== viewed,
    reviewActivity: readNumber(d['unread_pe_review_activity_count']) > 0,
    wishlistAnalysis: readNumber(d['WISHLIST_ANALYSIS_TAB']) === 1
  }
}

export function toIssueCategories(data: unknown): SupportIssueCategory[] {
  return asArray(asRecord(data)['data']).map((value) => {
    const c = asRecord(value)
    return {
      id: readString(c['id']) || readString(c['key']),
      name: readString(c['name']),
      questions: asArray(c['children']).map((child) => {
        const q = asRecord(child)
        return {
          id: readString(q['id']),
          titleHtml: readString(q['name']),
          contentHtml: readString(q['content'])
        }
      })
    }
  })
}

export function toDevFeedbackBody(input: DevFeedbackInput): Record<string, unknown> {
  const body: Record<string, unknown> = {
    feedback_type: input.type,
    function_type: input.functionType,
    desc: input.desc,
    contact: input.contact,
    extra_list: []
  }
  if (!input.appeal) return body
  return {
    ...body,
    feedback_username: input.appeal.nickname,
    feedback_userid: input.appeal.developerId,
    feedback_modulename: input.appeal.moduleName,
    feedback_moduletype: input.appeal.moduleType
  }
}

export function toFeedbackHistory(data: unknown): DevFeedbackHistoryEntry[] {
  return asArray(asRecord(data)['history_list']).map((value) => {
    const h = asRecord(value)
    return {
      fromOfficial: readString(h['type']) === 'admin',
      title: readString(h['title']),
      contentHtml: readString(h['content']),
      createdAt: readSeconds(h['create_time']),
      attachments: attachments(h['extra_list'])
    }
  })
}
