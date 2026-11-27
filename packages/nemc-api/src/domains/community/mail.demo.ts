/** 系统消息与开发者问题反馈的演示应答；打开详情即置为已读，与网页端观察到的行为一致。 */
import { reject, type DemoRoute } from '../../demo/demo-router'
import {
  continueFeedback,
  deleteMail,
  getFeedbackRecord,
  getMailDetail,
  getMailList,
  getMailNewCount,
  postFeedBack,
  readMail
} from '../../endpoints/endpoints.gen'
import { asArray, asRecord, readFlag, readNumber, readString } from '../../mapping/read'
import { demoHistories, demoMails, type DemoMail } from './mail-data.demo'

const TYPED = ['review_notice', 'important_notice', 'income_notice', 'system_notice'] as const

function counts(mails: readonly DemoMail[]) {
  const of = (type: string) => mails.filter((m) => m.mail_type === type)
  const unread = (list: readonly DemoMail[]) => list.filter((m) => !m.have_read).length
  return {
    count: mails.length,
    unread_count: unread(mails),
    feedback_count: of('issue_feedback').length,
    feedback_unread_count: unread(of('issue_feedback')),
    notice_count: of('system_notice').length,
    mail_counts: Object.fromEntries(TYPED.map((t) => [t, of(t).length])),
    unread_mail_counts: Object.fromEntries(TYPED.map((t) => [t, unread(of(t))]))
  }
}

function listMails(mails: readonly DemoMail[], query: URLSearchParams): unknown {
  const type = query.get('mail_type')
  const title = (query.get('title') ?? '').trim()
  const rows = mails
    .filter((m) => query.get('have_read') !== 'false' || !m.have_read)
    .filter((m) => !type || m.mail_type === type)
    .filter((m) => !title || m.title.includes(title))
    .sort((a, b) => b.time.localeCompare(a.time))
  const start = readNumber(query.get('start'))
  const span = readNumber(query.get('span'), 10)
  // 与真实平台一致：count 等分类计数都是全部邮件的统计，不随筛选条件变化（feedback-messages.md §5.2）
  return {
    ...counts(mails),
    mail: rows.slice(start, start + span).map(({ _id, title: t, time, have_read, mail_type }) => ({
      _id,
      title: t,
      time,
      have_read,
      mail_type
    }))
  }
}

const ids = (body: unknown): string[] =>
  asArray(asRecord(body)['mail_id_list']).map((v) => readString(v))

function feedbackRoutes(): DemoRoute[] {
  const histories = demoHistories()
  let seq = 1100
  const add = (id: string, entry: Record<string, unknown>) =>
    histories.set(id, [...(histories.get(id) ?? []), entry])
  const entry = (title: string, desc: string) => ({
    type: 'developer',
    title,
    content: desc,
    create_time: Math.floor(Date.now() / 1000),
    extra_list: []
  })
  return [
    {
      method: 'POST',
      path: postFeedBack.path(),
      handle: ({ body }) => {
        const b = asRecord(body)
        const desc = readString(b['desc']).trim()
        if (!desc) return reject('invalid_param', '反馈描述不能为空')
        seq += 1
        const id = `FB-DEMO-${seq}`
        add(id, entry(readString(b['feedback_type']), desc))
        return { feedback_id: id }
      }
    },
    {
      method: 'PUT',
      path: continueFeedback.path(':id'),
      handle: ({ params, body }) => {
        const id = params['id'] ?? ''
        if (!histories.has(id)) return reject('not_found', '反馈不存在')
        add(id, entry('继续沟通', readString(asRecord(body)['desc'])))
        return null
      }
    },
    {
      method: 'GET',
      path: getFeedbackRecord.path(':id'),
      handle: ({ params }) => {
        const list = histories.get(params['id'] ?? '')
        return list ? { history_list: list } : reject('not_found', '反馈不存在')
      }
    }
  ]
}

export function mailDemoRoutes(): DemoRoute[] {
  let mails = demoMails()
  return [
    { method: 'GET', path: getMailList.path(), handle: ({ query }) => listMails(mails, query) },
    {
      method: 'GET',
      path: getMailNewCount.path(),
      handle: () => ({ count: mails.filter((m) => !m.have_read).length })
    },
    {
      method: 'GET',
      path: getMailDetail.path(':id'),
      handle: ({ params }) => {
        const mail = mails.find((m) => m._id === params['id'])
        if (!mail) return reject('not_found', '邮件不存在或已删除')
        mail.have_read = true
        return { detail: mail.detail, extra_list: mail.extra_list, feedback_id: mail.feedback_id }
      }
    },
    {
      method: 'POST',
      path: readMail.path(),
      handle: ({ body }) => {
        const all = readFlag(asRecord(body)['read_all'])
        const selected = new Set(ids(body))
        for (const m of mails) if (all || selected.has(m._id)) m.have_read = true
        return null
      }
    },
    {
      method: 'POST',
      path: deleteMail.path(),
      handle: ({ body }) => {
        const selected = new Set(ids(body))
        mails = mails.filter((m) => !selected.has(m._id))
        return null
      }
    },
    ...feedbackRoutes()
  ]
}
