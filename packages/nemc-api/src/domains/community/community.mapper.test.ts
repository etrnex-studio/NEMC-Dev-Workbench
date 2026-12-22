import { describe, expect, it } from 'vitest'
import {
  formatRefundDate,
  parseConflict,
  toCommentPage,
  toExportParams,
  toFeedbackPage,
  toFeedbackParams,
  toLogUrl
} from './feedback.mapper'
import { readMailTime, toMailCounts, toMailParams, toRedSpots } from './mail.mapper'
import { toSquareAnalysis, toSquareContent } from './square.mapper'

const feedbackQuery = {
  start: 10,
  span: 10,
  keyword: ' 农场 ',
  types: [0, 4],
  replyCount: 0,
  dateRange: { from: '20261101', to: '20261124' },
  techServer: false,
  order: 'desc' as const
}

describe('玩家反馈参数', () => {
  it('多选用 __ 连接，空值不发送，排序转成大写', () => {
    expect(toFeedbackParams(feedbackQuery)).toEqual({
      start: 10,
      span: 10,
      fuzzy_key: '农场',
      type: '0__4',
      reply_count: 0,
      start_date: '20261101',
      end_date: '20261124',
      game_host: undefined,
      sort: 'create_time',
      order: 'DESC'
    })
    const empty = { ...feedbackQuery, keyword: '', types: [], replyCount: null, order: null }
    expect(toFeedbackParams({ ...empty, dateRange: null, techServer: true })).toMatchObject({
      fuzzy_key: undefined,
      type: undefined,
      reply_count: undefined,
      game_host: 'pe-tech',
      sort: undefined
    })
  })

  it('导出从头开始并带 export 与 time', () => {
    expect(toExportParams({ kind: 'feedback', query: feedbackQuery }, 1)).toMatchObject({
      start: 0,
      export: true,
      time: 1
    })
    const refund = {
      start: 0,
      span: 10,
      keyword: '',
      platform: null,
      reason: null,
      dateRange: null
    }
    expect(toExportParams({ kind: 'refund', query: refund }, 1)).toMatchObject({ span: 999_999 })
  })
})

describe('玩家反馈行', () => {
  it('字段名、秒转毫秒、组件冲突解析与回复条件', () => {
    const page = toFeedbackPage({
      count: 1,
      data: [
        {
          _id: 'f1',
          iid: '1',
          res_name: '模组',
          create_time: 1_795_000_000,
          type: '组件冲突',
          content: JSON.stringify({
            conflict_type: [0, 2],
            item_list: [{ name: '乙' }],
            detail: '遮挡'
          }),
          pic_list: ['https://a/1.png', 3],
          commit_nickname: '玩家',
          reply: '好',
          reply_again: false,
          forbid_reply: 1,
          have_log_file: true,
          feedback_log_file: '',
          urs: 'player@example.invalid'
        }
      ]
    })
    expect(page.total).toBe(1)
    const row = page.items[0]
    expect(row).toMatchObject({
      createdAt: 1_795_000_000_000,
      conflict: { types: [0, 2], mods: ['乙'], detail: '遮挡' },
      images: ['https://a/1.png', '3'],
      replyClosed: true,
      hasLog: true,
      logUrl: ''
    })
    expect(JSON.stringify(row)).not.toContain('example.invalid')
  })

  it('冲突内容不是 JSON 时按普通内容显示', () => {
    expect(parseConflict('卡顿')).toBeNull()
    expect(parseConflict('{"a":1}')).toBeNull()
  })

  it('评论的回复内容只在 commented_num 不为 0 时显示', () => {
    const rows = toCommentPage({
      data: [
        { _id: 'c1', commented_num: 0, developer_reply: [{ comment: '旧' }] },
        { _id: 'c2', commented_num: 1, developer_reply: [{ comment: '谢谢' }] },
        { _id: 'c3' }
      ]
    }).items
    expect(rows.map((r) => [r.reply, r.replied])).toEqual([
      ['', true],
      ['谢谢', true],
      ['', false]
    ])
  })

  it('评论的星级；回复状态只看 developer_reply，不看行里的 comment_state', () => {
    const rows = toCommentPage({
      data: [
        { _id: 'a', stars: '4', comment_state: '1' },
        { _id: 'b', stars: '0', comment_state: '0', developer_reply: [{ comment: '谢谢' }] },
        { _id: 'c', stars: 'x' }
      ]
    }).items
    expect(rows.map((r) => [r.stars, r.replied])).toEqual([
      [4, false],
      [null, true],
      [null, false]
    ])
  })

  it('退款日期与日志地址', () => {
    expect(formatRefundDate('20261120')).toBe('2026-11-20')
    expect(formatRefundDate('2026/11/20')).toBe('2026/11/20')
    expect(toLogUrl('')).toBe('')
    expect(toLogUrl({ feedback_log_file: 'https://x/log.zip' })).toBe('https://x/log.zip')
  })
})

describe('系统消息', () => {
  it('参数：未读只发 have_read=false，全部不发', () => {
    const q = { start: 0, span: 50, unreadOnly: true, type: null, title: '' }
    expect(toMailParams(q)).toEqual({
      start: 0,
      span: 50,
      have_read: false,
      mail_type: undefined,
      title: undefined
    })
  })

  it('计数：问题反馈与公告取单独字段', () => {
    const counts = toMailCounts({
      count: 9,
      unread_count: 4,
      feedback_count: 2,
      feedback_unread_count: 1,
      notice_count: 3,
      mail_counts: { review_notice: 1, important_notice: 2, income_notice: 1 },
      unread_mail_counts: { system_notice: 1, important_notice: 2 }
    })
    expect(counts.byType.issue_feedback).toEqual({ total: 2, unread: 1 })
    expect(counts.byType.system_notice).toEqual({ total: 3, unread: 1 })
    expect(counts.byType.income_notice).toEqual({ total: 1, unread: 0 })
  })

  it('时间：秒级时间戳与本地时间字符串', () => {
    expect(readMailTime(1_700_000_000)).toBe(1_700_000_000_000)
    expect(readMailTime('2026-11-23 10:00:00')).toBe(new Date(2026, 10, 23, 10).getTime())
    expect(readMailTime('')).toBeNull()
  })

  it('红点规则与开发者中心口径一致', () => {
    expect(toRedSpots({ CREDIT_POINT_CONFIG_VERSION: 3, CREDIT_POINT_PAGE_VIEW: 2 })).toEqual({
      creditPoint: true,
      reviewActivity: false,
      wishlistAnalysis: false
    })
    expect(
      toRedSpots({ CREDIT_POINT_CONFIG_VERSION: '3.0', CREDIT_POINT_PAGE_VIEW: 3 }).creditPoint
    ).toBe(false)
    expect(
      toRedSpots({ CREDIT_POINT_CONFIG_VERSION: '1.0.2', CREDIT_POINT_PAGE_VIEW: '1.0.1' })
        .creditPoint
    ).toBe(true)
    expect(toRedSpots({ CREDIT_POINT_CONFIG_VERSION: 3 }).creditPoint).toBe(false)
    expect(
      toRedSpots({ unread_pe_review_activity_count: 2, WISHLIST_ANALYSIS_TAB: 1 })
    ).toMatchObject({ reviewActivity: true, wishlistAnalysis: true })
  })
})

describe('广场', () => {
  it('内容多一层 data，涨跌按差值符号', () => {
    expect(
      toSquareContent({ data: { banner: [{ content_pic: 'p', jump_target: 't' }, {}] } })
    ).toEqual({ banners: [{ image: 'p', target: 't' }], popups: [] })
    const analysis = toSquareAnalysis({ this_month_diamond: 5, month_diamond_diff: -1 })
    expect(analysis.monthDiamond).toEqual({ value: 5, trend: 'down', reference: 0 })
    expect(analysis.dayDownload.trend).toBe('flat')
  })
})
