import { createNemcClient } from '@workbench/nemc-api'
import { createDemoPlatform } from '@workbench/nemc-api/demo'
import { isOk } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { newsView, squareView, toTarget } from './community.square'
import { badges, toMailDetailView, toRichText } from './community.service'

describe('平台 HTML 转富文本', () => {
  it('段落、链接与纯文本网址；只有 https 可以点击', () => {
    expect(
      toRichText(
        '<p>详见 <a href="https://a.example/doc">文档</a>。</p><p>或 https://b.example/x 与 http://c.example</p><img src="x">'
      )
    ).toEqual([
      [{ text: '详见 ' }, { text: '文档', url: 'https://a.example/doc' }, { text: '。' }],
      [
        { text: '或 ' },
        { text: 'https://b.example/x', url: 'https://b.example/x' },
        { text: ' 与 ' },
        { text: 'http://c.example' }
      ]
    ])
  })

  it('反馈占位符变成按钮标记，正文中去掉', () => {
    const view = toMailDetailView({
      html: '<p>已回复</p><p>{history_communicate_url}</p><p>{continue_feedback_url}</p>',
      attachments: [
        { name: '说明.pdf', url: 'https://a.example/f.pdf' },
        { name: '坏链接', url: 'javascript:alert(1)' }
      ],
      feedbackId: 'F1'
    })
    expect(view.body).toEqual([[{ text: '已回复' }]])
    expect(view).toMatchObject({ showHistory: true, showContinue: true, feedbackId: 'F1' })
    expect(view.attachments).toHaveLength(1)
  })
})

describe('广场跳转目标', () => {
  it('作品活动、外链、站内路径', () => {
    expect(toTarget('https://x.example/#/a?module_activity=7')).toEqual({
      kind: 'activity',
      activityId: '7'
    })
    expect(toTarget('https://x.example/news')).toEqual({
      kind: 'external',
      url: 'https://x.example/news'
    })
    expect(toTarget('https://dev.webapp.163.com/#/work')).toEqual({
      kind: 'internal',
      path: '/work'
    })
    expect(toTarget('http://x.example')).toEqual({ kind: 'none' })
    expect(toTarget('')).toEqual({ kind: 'none' })
  })
})

describe('演示账号的首页数据', () => {
  const client = () => createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch })

  it('广场、新闻与提醒都能读通', async () => {
    const c = client()
    const square = await squareView(c)
    expect(isOk(square) && square.value.banners.length > 0).toBe(true)
    const news = await newsView(c)
    expect(isOk(news) && news.value.items.length >= 3).toBe(true)
    const badge = await badges(c)
    expect(isOk(badge) && badge.value.unreadMail > 0).toBe(true)
  })
})
