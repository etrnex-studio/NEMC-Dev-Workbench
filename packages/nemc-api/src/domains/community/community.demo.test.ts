import { isOk, type Result } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { createNemcClient } from '../../client'
import { createDemoPlatform } from '../../demo'
import type { PlayerFeedbackQuery } from './community.types'

const client = () => createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch })

function value<T>(result: Result<T>): T {
  if (!isOk(result)) throw new Error(`${result.kind}: ${result.message}`)
  return result.value
}

const query: PlayerFeedbackQuery = {
  start: 0,
  span: 50,
  keyword: '',
  types: [],
  replyCount: null,
  dateRange: null,
  techServer: false,
  order: null
}

describe('演示平台：玩家反馈', () => {
  it('筛选、排序与回复', async () => {
    const { community } = client()
    const all = value(await community.feedbackList(query))
    expect(all.total).toBeGreaterThanOrEqual(10)
    expect(all.items.some((r) => r.conflict)).toBe(true)
    expect(all.items.some((r) => r.replyClosed)).toBe(true)
    const conflicts = value(await community.feedbackList({ ...query, types: [4] }))
    expect(conflicts.items.every((r) => r.type === '组件冲突')).toBe(true)
    const asc = value(await community.feedbackList({ ...query, order: 'asc' })).items
    expect(asc[0]?.createdAt).toBeLessThan(asc.at(-1)?.createdAt ?? 0)

    const open = all.items.find((r) => !r.reply && !r.replyClosed)
    expect(value(await community.replyFeedback(open?.id ?? '', '已修复'))).toBeNull()
    const once = value(await community.feedbackList({ ...query, replyCount: 1 }))
    expect(once.items.some((r) => r.id === open?.id && r.reply === '已修复')).toBe(true)
    const closed = all.items.find((r) => r.replyClosed)
    expect(await community.replyFeedback(closed?.id ?? '', '再次')).toMatchObject({
      kind: 'rejected'
    })
  })

  it('生成日志：先返回空数据，刷新后出现下载地址', async () => {
    const { community } = client()
    const pending = value(await community.feedbackList(query)).items.find(
      (r) => r.hasLog && !r.logUrl
    )
    expect(value(await community.requestLog(pending?.id ?? ''))).toBe('')
    const after = value(await community.feedbackList(query)).items.find((r) => r.id === pending?.id)
    expect(after?.logUrl).toMatch(/^https:/)
  })

  it('评论只能回复一次；退款与导出', async () => {
    const { community } = client()
    const comments = {
      start: 0,
      span: 50,
      keyword: '',
      tags: [],
      replied: false,
      dateRange: null,
      order: null
    }
    const open = value(await community.commentList(comments)).items[0]
    expect(value(await community.replyComment(open?.id ?? '', '谢谢'))).toBeNull()
    expect(await community.replyComment(open?.id ?? '', '再次')).toMatchObject({
      kind: 'rejected'
    })
    const refund = {
      start: 0,
      span: 50,
      keyword: '',
      platform: null,
      reason: '不好玩',
      dateRange: null
    }
    expect(value(await community.refundList(refund)).items).toHaveLength(1)
    const file = value(await community.exportList({ kind: 'refund', query: refund }))
    expect(file.fileName).toBe('演示导出.csv')
    expect(new TextDecoder().decode(file.bytes)).toContain('不好玩')
  })
})

describe('演示平台：系统消息与问题反馈', () => {
  it('打开详情置为已读，全标已读与删除', async () => {
    const { community } = client()
    const unread = value(await community.unreadMailCount())
    const page = value(
      await community.mails({ start: 0, span: 50, unreadOnly: true, type: null, title: '' })
    )
    expect(page.items.every((m) => !m.read)).toBe(true)
    const feedbackMail = page.items.find((m) => m.type === 'issue_feedback')
    const detail = value(await community.mailDetail(feedbackMail?.id ?? ''))
    expect(detail.html).toContain('{continue_feedback_url}')
    expect(detail.feedbackId).not.toBe('')
    expect(value(await community.unreadMailCount())).toBe(unread - 1)

    expect(value(await community.markMailsRead('all'))).toBeNull()
    expect(value(await community.mailCounts()).unread).toBe(0)
    const before = value(await community.mailCounts()).total
    expect(value(await community.deleteMails([feedbackMail?.id ?? '']))).toBeNull()
    expect(value(await community.mailCounts()).total).toBe(before - 1)
  })

  it('列表总数按查询条件取分类计数，不用全部邮件的 count', async () => {
    const { community } = client()
    const q = { start: 0, span: 50, title: '' }
    const counts = value(await community.mailCounts())
    const important = value(
      await community.mails({ ...q, unreadOnly: true, type: 'important_notice' })
    )
    expect(important.total).toBe(counts.byType.important_notice.unread)
    expect(important.items).toHaveLength(important.total)
    const all = value(await community.mails({ ...q, unreadOnly: false, type: null }))
    expect(all.total).toBe(counts.total)
    const searched = value(
      await community.mails({ ...q, unreadOnly: false, type: null, title: '演示' })
    )
    expect(searched.total).toBe(searched.items.length)
  })

  it('提交反馈、继续沟通与沟通记录', async () => {
    const { community } = client()
    const id = value(
      await community.submitDevFeedback({
        type: 'Bug反馈',
        functionType: 'Modsdk',
        desc: '演示描述',
        contact: ''
      })
    )
    expect(value(await community.continueDevFeedback(id, '补充说明'))).toBeNull()
    const history = value(await community.feedbackHistory(id))
    expect(history.map((h) => h.contentHtml)).toEqual(['演示描述', '补充说明'])
    expect(value(await community.issues()).length).toBeGreaterThan(0)
  })

  it('广场与红点', async () => {
    const { community } = client()
    expect(value(await community.squareNews()).total).toBe(5)
    expect(value(await community.squareContent()).banners.length).toBeGreaterThan(0)
    expect(value(await community.squareAnalysis()).monthDownload.trend).toBe('down')
    // 显示开关与红点接口也被其他功能区使用，这里只确认能读通
    expect(value(await community.squareVisibility()).square).toBe(true)
    expect(typeof value(await community.redSpots()).creditPoint).toBe('boolean')
  })
})
