import { describe, expect, it } from 'vitest'
import { classifyLink } from './links'
import { renderDoc } from './render'
import { searchDocs } from './search'
import { slugify } from './slugify'

describe('文档渲染', () => {
  it('锚点与 VuePress 一致', () => {
    expect(slugify('ModSdk开发者手册')).toBe('modsdk开发者手册')
    expect(slugify('CanSee')).toBe('cansee')
    expect(slugify('1. 开始 (入门)')).toBe('_1-开始-入门')
  })

  it('不渲染原始 HTML；标题带锚点并收集小节；标签、表格、代码块与图片按规则输出', () => {
    const doc = renderDoc(
      [
        '# 地图',
        '',
        '## CanSee',
        '',
        '`服务端` `其他` <script>alert(1)</script>',
        '',
        '| a | b |',
        '| --- | --- |',
        '| 1 | 2 |',
        '',
        '```python',
        'import mod',
        '```',
        '',
        '![站内](https://mc.163.com/dev/a.png) ![外部](https://evil.invalid/b.png)',
        '',
        '## CanSee'
      ].join('\n')
    )
    expect(doc.headings).toEqual([
      { level: 2, title: 'CanSee', id: 'cansee' },
      { level: 2, title: 'CanSee', id: 'cansee-1' }
    ])
    expect(doc.html).toContain('<h1 id="地图">')
    expect(doc.html).toContain('<span class="doc-label is-server">服务端</span> <code>其他</code>')
    expect(doc.html).toContain('&lt;script&gt;')
    expect(doc.html).toContain('<div class="doc-table"><table>')
    expect(doc.html).toContain('<span class="hljs-keyword">import</span>')
    expect(doc.html).toContain('<img src="https://mc.163.com/dev/a.png" alt="站内" loading="lazy">')
    expect(doc.html).not.toContain('evil.invalid')
  })
})

describe('链接与搜索', () => {
  it('区分站内文档、本页锚点与外链', () => {
    expect(
      classifyLink(
        'https://mc.163.com/dev/mcmanual/mc-dev/mcdocs/1-ModAPI/%E5%9C%B0%E5%9B%BE.html#%E5%9C%B0%E5%9B%BE'
      )
    ).toEqual({
      kind: 'doc',
      section: 'mcdocs',
      path: '/mcdocs/1-ModAPI/%E5%9C%B0%E5%9B%BE.html',
      anchor: '地图'
    })
    expect(classifyLink('#cansee')).toEqual({ kind: 'anchor', anchor: 'cansee' })
    expect(classifyLink('https://mc.163.com/dev/news.html')).toEqual({
      kind: 'external',
      url: 'https://mc.163.com/dev/news.html'
    })
    expect(classifyLink('javascript:alert(1)')).toBeNull()
  })

  it('标题命中排在小节前面，多个词都要命中', () => {
    const pages = [
      { path: '/a', title: '地图', headers: [{ level: 2, title: 'CanSee' }] },
      { path: '/b', title: '实体', headers: [{ level: 2, title: '地图 坐标' }] }
    ]
    expect(searchDocs(pages, '地图')).toEqual([
      { path: '/a', title: '地图', heading: null },
      { path: '/b', title: '实体', heading: '地图 坐标' }
    ])
    expect(searchDocs(pages, 'cansee 不存在')).toEqual([])
  })
})
