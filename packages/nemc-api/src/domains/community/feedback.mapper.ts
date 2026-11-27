import {
  asArray,
  asRecord,
  readFlag,
  readNumber,
  readSeconds,
  readString,
  type Page
} from '../../mapping/read'
import type {
  PlayerCommentQuery,
  CommunityExport,
  FeedbackConflict,
  CommunityDateRange,
  PlayerFeedbackQuery,
  PlayerComment,
  PlayerFeedback,
  RefundRecordQuery,
  RefundRecord,
  CommunitySortOrder
} from './community.types'

type Params = Record<string, string | number | boolean | undefined>

const CONFLICT_TYPE = '组件冲突'

// 空值参数不发送，与网页端的表格组件一致
const text = (value: string): string | undefined => value.trim() || undefined
const joined = (values: readonly number[]): string | undefined =>
  values.length ? values.join('__') : undefined
const order = (value: CommunitySortOrder | null): string | undefined =>
  value ? value.toUpperCase() : undefined

function dates(range: CommunityDateRange | null): Params {
  return range ? { start_date: range.from, end_date: range.to } : {}
}

export function toFeedbackParams(q: PlayerFeedbackQuery): Params {
  return {
    start: q.start,
    span: q.span,
    fuzzy_key: text(q.keyword),
    type: joined(q.types),
    reply_count: q.replyCount ?? undefined,
    ...dates(q.dateRange),
    game_host: q.techServer ? 'pe-tech' : undefined,
    sort: q.order ? 'create_time' : undefined,
    order: order(q.order)
  }
}

export function toRefundParams(q: RefundRecordQuery): Params {
  return {
    start: q.start,
    span: q.span,
    fuzzy_key: text(q.keyword),
    platform: q.platform ?? undefined,
    refund_reason: q.reason ?? undefined,
    ...dates(q.dateRange)
  }
}

export function toCommentParams(q: PlayerCommentQuery): Params {
  return {
    start: q.start,
    span: q.span,
    fuzzy_key: text(q.keyword),
    comment_tag: joined(q.tags),
    comment_state: q.replied === null ? undefined : q.replied ? 1 : 0,
    ...dates(q.dateRange),
    sort: q.order ? 'publish_time' : undefined,
    order: order(q.order)
  }
}

/** 导出沿用当前筛选；网页端导出退款时 span=999999、评论时 span=99999。 */
export function toExportParams(request: CommunityExport, time: number): Params {
  const base = { export: true, time }
  if (request.kind === 'refund') {
    return { ...toRefundParams(request.query), start: 0, span: 999_999, ...base }
  }
  if (request.kind === 'comment') {
    return { ...toCommentParams(request.query), start: 0, span: 99_999, ...base }
  }
  return { ...toFeedbackParams(request.query), start: 0, span: 99_999, ...base }
}

function page<T>(data: unknown, map: (row: Readonly<Record<string, unknown>>) => T): Page<T> {
  const d = asRecord(data)
  return { total: readNumber(d['count']), items: asArray(d['data']).map((v) => map(asRecord(v))) }
}

/** 组件冲突的 content 是 JSON 字符串；解析失败时按普通内容显示。 */
export function parseConflict(content: string): FeedbackConflict | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    return null
  }
  const c = asRecord(parsed)
  if (!('detail' in c) && !('conflict_type' in c)) return null
  return {
    types: asArray(c['conflict_type']).map((v) => readNumber(v, -1)),
    mods: asArray(c['item_list'])
      .map((v) => readString(asRecord(v)['name']))
      .filter(Boolean),
    detail: readString(c['detail'])
  }
}

const strings = (value: unknown): string[] =>
  asArray(value)
    .map((v) => readString(v))
    .filter(Boolean)

export function toFeedbackPage(data: unknown): Page<PlayerFeedback> {
  return page(data, (r) => {
    const type = readString(r['type'])
    const content = readString(r['content'])
    return {
      id: readString(r['_id']),
      itemId: readString(r['iid']),
      itemName: readString(r['res_name']),
      createdAt: readSeconds(r['create_time']),
      type,
      content,
      conflict: type === CONFLICT_TYPE ? parseConflict(content) : null,
      images: strings(r['pic_list']),
      nickname: readString(r['commit_nickname']),
      reply: readString(r['reply']),
      replyClosed: readFlag(r['reply_again']) || readFlag(r['forbid_reply']),
      hasLog: readFlag(r['have_log_file']),
      logUrl: readString(r['feedback_log_file'])
    }
  })
}

/** 退款日期是 8 位字符串 YYYYMMDD。 */
export function formatRefundDate(value: string): string {
  return /^\d{8}$/.test(value)
    ? `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6)}`
    : value
}

export function toRefundPage(data: unknown): Page<RefundRecord> {
  return page(data, (r) => ({
    itemId: readString(r['iid']),
    itemName: readString(r['res_name']),
    platform: readString(r['platform']),
    refundDate: formatRefundDate(readString(r['refund_time'])),
    reason: readString(r['refund_reason']),
    remarks: readString(r['refund_remarks']),
    nickname: readString(r['role_name'])
  }))
}

/** 星级：平台返回数字字符串，1–5 之外（包括 0）视为没有评分。 */
function readStars(value: unknown): number | null {
  const n = readNumber(value)
  return n !== null && Number.isInteger(n) && n >= 1 && n <= 5 ? n : null
}

export function toCommentPage(data: unknown): Page<PlayerComment> {
  return page(data, (r) => {
    const replies = asArray(r['developer_reply'])
    const first = readString(asRecord(replies[0])['comment'])
    return {
      id: readString(r['_id']),
      itemId: readString(r['iid']),
      itemName: readString(r['res_name']),
      publishedAt: readSeconds(r['publish_time']),
      tag: readString(r['comment_tag']),
      content: readString(r['user_comment']),
      stars: readStars(r['stars']),
      reply: readNumber(r['commented_num']) !== 0 ? first : '',
      // 与网页端一致只看 developer_reply；行里的 comment_state 与同名筛选参数含义不同，不能用来判断
      replied: replies.length > 0,
      nickname: readString(r['nickname']),
      playerUid: readString(r['uid']),
      hasLog: readFlag(r['have_log_file']),
      logUrl: readString(r['feedback_log_file'])
    }
  })
}

/** 生成日志：data 为空表示正在打包，否则可能直接给出下载地址。 */
export function toLogUrl(data: unknown): string {
  if (typeof data === 'string') return data
  const d = asRecord(data)
  return readString(d['feedback_log_file']) || readString(d['url'])
}

/** 服务器筛选只对参与先锋服测试的账号显示（users/me 的 in_tech_test）。 */
export const toTechTest = (data: unknown): boolean => readFlag(asRecord(data)['in_tech_test'])
