/** 玩家反馈管理的演示应答：筛选、排序、分页、导出与三种写操作只改变本实例的内存状态。 */
import { raw, reject, type DemoRoute } from '../../demo/demo-router'
import {
  commentReply,
  feedbackReply,
  getCommentsList,
  getFeedbackList,
  getFeedbackLogFile,
  getRefundList
} from '../../endpoints/endpoints.gen'
import { asRecord, readFlag, readNumber, readString } from '../../mapping/read'
import {
  commentRows,
  demoLogUrl,
  feedbackRows,
  refundRows,
  ymd,
  DAY,
  type Row
} from './feedback-data.demo'

type Filter = (row: Row) => boolean

const localDate = (seconds: unknown): string => ymd((Date.now() / 1000 - readNumber(seconds)) / DAY)

function keyword(query: URLSearchParams): Filter {
  const key = (query.get('fuzzy_key') ?? '').trim()
  return (r) =>
    !key || readString(r['iid']).includes(key) || readString(r['res_name']).includes(key)
}

function dateRange(query: URLSearchParams, read: (row: Row) => string): Filter {
  const from = query.get('start_date') ?? ''
  const to = query.get('end_date') ?? ''
  return (r) => (!from || read(r) >= from) && (!to || read(r) <= to)
}

function oneOf(query: URLSearchParams, name: string, read: (row: Row) => string): Filter {
  const values = (query.get(name) ?? '').split('__').filter(Boolean)
  return (r) => !values.length || values.includes(read(r))
}

const REPLY_COUNT: Readonly<Record<string, Filter>> = {
  '0': (r) => !readString(r['reply']),
  '1': (r) => Boolean(readString(r['reply'])) && !readFlag(r['reply_again']),
  '2': (r) => readFlag(r['reply_again'])
}

const COMMENT_STATE: Readonly<Record<string, Filter>> = {
  '0': (r) => !readNumber(r['commented_num']),
  '1': (r) => readNumber(r['commented_num']) > 0
}

function sorted(rows: Row[], query: URLSearchParams): Row[] {
  const field = query.get('sort')
  if (!field) return rows
  const sign = query.get('order') === 'ASC' ? 1 : -1
  return [...rows].sort((a, b) => sign * (readNumber(a[field]) - readNumber(b[field])))
}

const csv = (rows: readonly Row[], keys: readonly string[]): string =>
  '﻿' +
  [keys.join(','), ...rows.map((r) => keys.map((k) => `"${readString(r[k])}"`).join(','))].join(
    '\n'
  )

/** 列表应答；带 export=true 时返回 CSV 文件。 */
function list(rows: Row[], query: URLSearchParams, columns: readonly string[]): unknown {
  if (query.get('export') === 'true') {
    return raw(csv(rows, columns), 'text/csv; charset=utf-8', {
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent('演示导出.csv')}`
    })
  }
  const start = readNumber(query.get('start'))
  const span = readNumber(query.get('span'), 10)
  return { count: rows.length, data: rows.slice(start, start + span) }
}

const apply = (rows: Row[], filters: readonly Filter[]): Row[] =>
  rows.filter((r) => filters.every((f) => f(r)))

const content = (body: unknown): string => readString(asRecord(body)['content']).trim()

function replyFeedback(row: Row | undefined, text: string): unknown {
  if (!row) return reject('not_found', '反馈不存在')
  if (!text || text.length > 500) return reject('invalid_param', '回复内容不能为空且不超过500字')
  if (readFlag(row['reply_again']) || readFlag(row['forbid_reply'])) {
    return reject('forbidden', '该反馈不能再回复')
  }
  const previous = readString(row['reply'])
  row['reply'] = previous ? `${previous}\n${text}` : text
  if (previous) row['reply_again'] = true
  return null
}

function replyComment(row: Row | undefined, text: string): unknown {
  if (!row) return reject('not_found', '评论不存在')
  if (!text || text.length > 100) return reject('invalid_param', '回复内容不能为空且不超过100字')
  if (readNumber(row['commented_num']) > 0) return reject('forbidden', '评论只能回复一次')
  row['developer_reply'] = [{ comment: text }]
  row['commented_num'] = 1
  return null
}

/** 第一次请求开始打包并返回空数据；打包完成后列表里出现下载地址。 */
function packLog(row: Row | undefined): unknown {
  if (!row || !readFlag(row['have_log_file'])) return reject('not_found', '没有可生成的日志')
  if (!readString(row['feedback_log_file'])) row['feedback_log_file'] = demoLogUrl(row._id)
  return ''
}

function feedbackList(rows: Row[], query: URLSearchParams): unknown {
  const filters = [
    keyword(query),
    oneOf(query, 'type', (r) => readString(r['type_code'])),
    REPLY_COUNT[query.get('reply_count') ?? ''] ?? (() => true),
    dateRange(query, (r) => localDate(r['create_time']))
  ]
  const columns = ['res_name', 'iid', 'type', 'content', 'commit_nickname', 'reply']
  return list(sorted(apply(rows, filters), query), query, columns)
}

function refundList(rows: Row[], query: URLSearchParams): unknown {
  const filters = [
    keyword(query),
    oneOf(query, 'platform', (r) => readString(r['platform'])),
    oneOf(query, 'refund_reason', (r) => readString(r['refund_reason'])),
    dateRange(query, (r) => readString(r['refund_time']))
  ]
  const columns = ['res_name', 'iid', 'platform', 'refund_time', 'refund_reason', 'role_name']
  return list(apply(rows, filters), query, columns)
}

function commentList(rows: Row[], query: URLSearchParams): unknown {
  const filters = [
    keyword(query),
    oneOf(query, 'comment_tag', (r) => readString(r['tag_code'])),
    COMMENT_STATE[query.get('comment_state') ?? ''] ?? (() => true),
    dateRange(query, (r) => localDate(r['publish_time']))
  ]
  const columns = ['res_name', 'iid', 'comment_tag', 'user_comment', 'nickname']
  return list(sorted(apply(rows, filters), query), query, columns)
}

export function feedbackDemoRoutes(): DemoRoute[] {
  const feedback = feedbackRows()
  const refunds = refundRows()
  const comments = commentRows()
  const byId = (rows: Row[], id: string | undefined) => rows.find((r) => r._id === id)
  return [
    {
      method: 'GET',
      path: getFeedbackList.path(),
      handle: ({ query }) => feedbackList(feedback, query)
    },
    {
      method: 'GET',
      path: getRefundList.path(),
      handle: ({ query }) => refundList(refunds, query)
    },
    {
      method: 'GET',
      path: getCommentsList.path(),
      handle: ({ query }) => commentList(comments, query)
    },
    {
      method: 'PUT',
      path: feedbackReply.path(':id'),
      handle: ({ params, body }) => replyFeedback(byId(feedback, params['id']), content(body))
    },
    {
      method: 'PUT',
      path: commentReply.path(':id'),
      handle: ({ params, body }) => replyComment(byId(comments, params['id']), content(body))
    },
    {
      method: 'PUT',
      path: getFeedbackLogFile.path(':id'),
      handle: ({ params }) => packLog(byId([...feedback, ...comments], params['id']))
    }
  ]
}
