import { describe, expect, it } from 'vitest'
import { createMemoryStore } from '../../infra/json-store'
import { buildCatalog } from './devdocs.catalog'
import { createDocFavorites, emptyFavorites, type FavoritesFile } from './devdocs.favorites'
import { LiteralError, parseLiteral } from './devdocs.literal'
import { pageToMarkdown } from './devdocs.markdown'
import { extractSiteData, findAppScript } from './devdocs.site'

describe('字面量解析', () => {
  it('读取对象、数组、字符串转义、!0/!1 与数字', () => {
    const source = String.raw`x={a:"\u4e2d",'b':[1,-2.5,!0,!1,null],c:{d:'it\'s'},e:void 0}`
    expect(parseLiteral(source, 2)).toEqual({
      a: '中',
      b: [1, -2.5, true, false, null],
      c: { d: "it's" },
      e: undefined
    })
  })

  it('遇到函数或变量引用时失败，不执行代码', () => {
    expect(() => parseLiteral('{a:function(){}}', 0)).toThrow(LiteralError)
    expect(() => parseLiteral('{a:window}', 0)).toThrow(LiteralError)
    expect(() => parseLiteral('{a:`${x}`}', 0)).toThrow(LiteralError)
  })
})

describe('站点数据与目录', () => {
  const appJs =
    'var na={title:"站",pages:[' +
    '{title:"概述",path:"/mcdocs/0-%E6%A6%82%E8%BF%B0.html",headers:[{level:2,title:"开始",slug:"s"}]},' +
    '{title:"地图",path:"/mcdocs/api/%E5%9C%B0%E5%9B%BE.html"},' +
    '{title:"",path:"/mcdocs/extra/%E5%85%B6%E4%BB%96.html"},' +
    '{title:"别的部分",path:"/mcguide/x.html"}' +
    '],themeConfig:{sidebar:{"/mcdocs/":[{title:"概述",collapsable:!0,children:["/mcdocs/0-概述"]},' +
    '{title:"接口",children:[["/mcdocs/api/地图","地图接口"]]}]}}}'

  it('从入口页找到 app.js，从 app.js 取出 pages 与 sidebar', () => {
    expect(findAppScript('<script src="/dev/mcmanual/mc-dev/assets/js/app.1a2b.js">')).toEqual({
      url: 'https://mc.163.com/dev/mcmanual/mc-dev/assets/js/app.1a2b.js',
      version: '1a2b'
    })
    const data = extractSiteData(appJs)
    expect(data.pages).toHaveLength(4)
  })

  it('按 sidebar 分组，只收本部分的页面，没列出的放进其他页面', () => {
    const { pages, sidebar } = extractSiteData(appJs)
    const catalog = buildCatalog('mcdocs', pages, sidebar)
    expect(catalog.pages.map((p) => p.title)).toEqual(['概述', '地图', '其他'])
    expect(catalog.tree).toEqual([
      {
        title: '概述',
        path: null,
        children: [{ title: '概述', path: '/mcdocs/0-%E6%A6%82%E8%BF%B0.html', children: [] }]
      },
      {
        title: '接口',
        path: null,
        children: [{ title: '地图接口', path: '/mcdocs/api/%E5%9C%B0%E5%9B%BE.html', children: [] }]
      },
      {
        title: '其他页面',
        path: null,
        children: [{ title: '其他', path: '/mcdocs/extra/%E5%85%B6%E4%BB%96.html', children: [] }]
      }
    ])
  })
})

describe('正文转换', () => {
  const html =
    '<div class="sidebar">目录</div><div class="theme-default-content content__default">' +
    '<h1 id="t"><a href="#t" class="header-anchor">#</a> 标题</h1>' +
    '<p><span style="color:#ff5555;">服务端</span>说明<script>x()</script></p>' +
    '<ul><li><p>参数</p><table><tr><th>名</th><th><div style="width:4em;">类型</div></th></tr>' +
    '<tr><td>a|b</td><td>str</td></tr></table></li></ul>' +
    '<div class="language-python extra-class"><pre class="language-python"><code><span class="token keyword">import</span> mod\n</code></pre></div>' +
    '<p><img src="/dev/mcmanual/mc-dev/assets/img/a.png" alt="图"> <a href="./b.html#x">下一页</a>' +
    ' <a href="https://example.com" target="_blank">外链<span class="sr-only">(opens new window)</span><svg></svg></a></p>' +
    '</div><div class="page-nav">上一页</div>'

  it('只取正文；标签、表格、代码块、图片与链接按规则转换', () => {
    const md = pageToMarkdown(html, 'https://mc.163.com/dev/mcmanual/mc-dev/mcdocs/a/p.html')
    expect(md).toBe(
      [
        '# 标题',
        '',
        '`服务端` 说明',
        '',
        '-   参数',
        '',
        '    | 名 | 类型 |',
        '    | --- | --- |',
        String.raw`    | a\|b | str |`,
        '',
        '```python',
        'import mod',
        '```',
        '',
        '![图](https://mc.163.com/dev/mcmanual/mc-dev/assets/img/a.png) ' +
          '[下一页](https://mc.163.com/dev/mcmanual/mc-dev/mcdocs/a/b.html#x) [外链](https://example.com/)'
      ].join('\n')
    )
  })

  it('没有正文容器时返回 null', () => {
    expect(pageToMarkdown('<html></html>', 'https://mc.163.com/dev/')).toBeNull()
  })
})

describe('文档收藏', () => {
  const memoryStore = () => createMemoryStore<FavoritesFile>(emptyFavorites())

  it('新收藏排在最前；读取目录时清掉已不存在的页面并更新标题', async () => {
    const favorites = createDocFavorites(memoryStore(), () => 1)
    await favorites.set({ section: 'mcdocs', path: '/mcdocs/a.html', title: 'A' }, true)
    await favorites.set({ section: 'mcdocs', path: '/mcdocs/b.html', title: 'B' }, true)
    await favorites.set({ section: 'mcguide', path: '/mcguide/c.html', title: 'C' }, true)
    await favorites.prune('mcdocs', [{ path: '/mcdocs/a.html', title: 'A 新标题', headers: [] }])
    expect((await favorites.list()).map((f) => `${f.path}:${f.title}`)).toEqual([
      '/mcguide/c.html:C',
      '/mcdocs/a.html:A 新标题'
    ])
    expect(
      await favorites.set({ section: 'mcdocs', path: '/mcdocs/a.html', title: '' }, false)
    ).toHaveLength(1)
  })
})
