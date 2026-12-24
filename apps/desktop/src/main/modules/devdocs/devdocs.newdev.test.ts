import { describe, expect, it, vi } from 'vitest'
import { ok } from '@workbench/shared'
import { createMemoryStore } from '../../infra/json-store'
import type { PublicFetch } from '../../infra/public-fetch'
import type { DocsCache } from './devdocs.cache'
import { createDocFavorites, emptyFavorites, type FavoritesFile } from './devdocs.favorites'
import { pageToMarkdown } from './devdocs.markdown'
import {
  extractMiniSearchJson,
  parseMiniSearchJson,
  searchParsedMiniSearch,
  tokenizeNewdevQuery
} from './devdocs.newdev-search'
import {
  buildNewdevCatalog,
  findNewdevAssets,
  newdevHashKey,
  normalizeNewdevLink,
  parseNewdevMetadata
} from './devdocs.newdev-site'
import { createDevDocsService } from './devdocs.service'

const logger = { debug() {}, info() {}, warn() {}, error() {} }

const CDN = 'https://nie.res.netease.com/mc/pc/gw/20260821163852'
const NEWDEV_INDEX = `<!doctype html><head>
<script type="module" src="${CDN}/assets/chunks/metadata.abc123.js"></script>
<link rel="modulepreload" href="${CDN}/assets/chunks/theme.def456.js">
</head>`

const HASH_MAP = {
  'api_modapi-beta_gengxinxinxi_3.11.md': 'h311',
  'guide_ui-dev.md': 'hui1'
}
const SITE_DATA = {
  themeConfig: {
    sidebar: {
      '/api/': [
        {
          text: 'ModAPI-Beta',
          items: [{ text: '3.11 更新日志', link: '/api/ModAPI-Beta/gengxinxinxi/3.11' }]
        }
      ],
      '/guide/': [{ text: '界面开发', link: '/guide/ui-dev' }],
      '/mcguide/': []
    }
  }
}
const META_JS =
  `window.__VP_HASH_MAP__=JSON.parse(${JSON.stringify(JSON.stringify(HASH_MAP))});` +
  `window.__VP_SITE_DATA__=deserializeFunctions(JSON.parse(${JSON.stringify(JSON.stringify(SITE_DATA))}));`
const THEME_JS = `import("./@localSearchIndex.idx1.js");const p="assets/chunks/@localSearchIndex.idx1.js";`
const LOADER_JS = `const t={root:()=>import("./@localSearchIndexroot.root9.js")};export{t as default};`
const MINI_JSON = JSON.stringify({
  documentIds: { '0': '/newdev/docs/api/ModAPI-Beta/gengxinxinxi/3.11.html#3-11' },
  storedFields: { '0': { title: '3.11 更新日志', titles: ['ModAPI-Beta'] } },
  index: [
    ['3.11', { '0': { '0': 2 } }],
    ['renderdragon', { '2': { '0': 1 } }]
  ]
})
const ROOT_CHUNK = `const e=\`${MINI_JSON}\`;export{e as default};`
const VP_PAGE = `<main><div style="position:relative;" class="vp-doc _newdev_docs_api" data-v-abc=""><div><h1>3.11 <a class="header-anchor" href="#3-11">\u200b</a></h1><div class="custom-block tip"><p>注意事项</p></div><div class="language-python"><button class="copy"></button><span class="lang">python</span><pre><code>print(1)</code></pre><div class="line-numbers-wrapper"><span class="line-number">1</span></div></div></div></div></main>`

function memoryCache(): DocsCache {
  const map = new Map<string, Parameters<DocsCache['set']>[1]>()
  return {
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => void map.set(k, v)
  }
}

describe('newdev VitePress 文档解析与 Markdown 转换', () => {
  it('解析入口脚本、元数据、sidebar 树与页级哈希键', () => {
    const assets = findNewdevAssets(NEWDEV_INDEX)
    expect(assets).toEqual({
      metadataUrl: `${CDN}/assets/chunks/metadata.abc123.js`,
      version: 'abc123',
      themeUrl: `${CDN}/assets/chunks/theme.def456.js`
    })
    const meta = parseNewdevMetadata(META_JS)
    const built = buildNewdevCatalog('new-api', meta)
    expect(built.pages).toEqual([
      { path: '/api/ModAPI-Beta/gengxinxinxi/3.11.html', title: '3.11 更新日志', headers: [] }
    ])
    expect(built.pageHashes['/api/ModAPI-Beta/gengxinxinxi/3.11.html']).toBe('h311')
    expect(normalizeNewdevLink('/guide/ui-dev')).toBe('/guide/ui-dev.html')
    expect(newdevHashKey('/api/ModAPI-Beta/gengxinxinxi/3.11.html')).toBe(
      'api_modapi-beta_gengxinxinxi_3.11.md'
    )
  })

  it('转换 VitePress vp-doc 正文（含前置 style 属性）并去掉零宽空格、复制按钮与行号列', () => {
    const md = pageToMarkdown(
      VP_PAGE,
      'https://mc.163.com/newdev/docs/api/ModAPI-Beta/gengxinxinxi/3.11.html'
    )
    expect(md).toContain('# 3.11')
    expect(md).not.toContain('\u200b')
    expect(md).toContain('> 注意事项')
    expect(md).toContain('```python\nprint(1)\n```')
    expect(md).not.toMatch(/```\s+1$/)
  })

  it('extractMiniSearchJson 正确反转义模板字符串与普通双引号字符串', () => {
    const rawObj = {
      documentIds: { '0': '/newdev/docs/guide/' },
      storedFields: { '0': { title: '模板 `a` ${b} \\ "c"', titles: [] } },
      index: []
    }
    const rawJson = JSON.stringify(rawObj)
    const escapedTpl = rawJson.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')
    const tplChunk = `const e=\`${escapedTpl}\`;export{e as default};// trailing \`tick\``
    expect(JSON.parse(extractMiniSearchJson(tplChunk))).toEqual(rawObj)

    const quotedChunk = `const e=${JSON.stringify(rawJson)};export{e as default};`
    expect(JSON.parse(extractMiniSearchJson(quotedChunk))).toEqual(rawObj)
  })

  it('MiniSearch 分词与倒排查询按页面汇总结果（含目录首页与百分号编码中文路径）', () => {
    expect(tokenizeNewdevQuery('ModAPI RenderDragon')).toEqual(['modapi', 'renderdragon'])
    const parsed = parseMiniSearchJson(extractMiniSearchJson(ROOT_CHUNK))
    const pages = new Map([
      [
        '/api/modapi-beta/gengxinxinxi/3.11.html',
        {
          section: 'new-api' as const,
          path: '/api/ModAPI-Beta/gengxinxinxi/3.11.html',
          title: '3.11 更新日志',
          trail: ['ModAPI-Beta']
        }
      ],
      [
        '/guide/index.html',
        {
          section: 'new-guide' as const,
          path: '/guide/index.html',
          title: '开发指南首页',
          trail: []
        }
      ],
      [
        '/guide/中文文档.html',
        {
          section: 'new-guide' as const,
          path: '/guide/中文文档.html',
          title: '中文文档',
          trail: []
        }
      ]
    ])
    const hits = searchParsedMiniSearch({
      index: parsed,
      keyword: 'RenderDragon',
      section: 'new-api',
      pages
    })
    expect(hits).toHaveLength(1)
    expect(hits[0]?.path).toBe('/api/ModAPI-Beta/gengxinxinxi/3.11.html')

    const encodedIndex = parseMiniSearchJson(
      JSON.stringify({
        documentIds: {
          '0': '/newdev/docs/guide/',
          '1': '/newdev/docs/guide/%E4%B8%AD%E6%96%87%E6%96%87%E6%A1%A3'
        },
        storedFields: {
          '0': { title: '开发指南首页', titles: [] },
          '1': { title: '中文文档', titles: [] }
        },
        index: [['guidekey', { '0': { '0': 1, '1': 1 } }]]
      })
    )
    const encodedHits = searchParsedMiniSearch({
      index: encodedIndex,
      keyword: 'guidekey',
      section: 'new-guide',
      pages
    })
    expect(encodedHits.map((h) => h.path).sort()).toEqual([
      '/guide/index.html',
      '/guide/中文文档.html'
    ])
  })
})

describe('DevDocsService 新版文档集成', () => {
  it('命中页级内容哈希缓存时二次读页零网络请求，全文搜索懒加载索引并可干净销毁', async () => {
    const fetch = vi.fn<PublicFetch>(async (url) => {
      if (url === 'https://mc.163.com/newdev/docs/') {
        return ok({ status: 200, text: NEWDEV_INDEX, lastModified: null })
      }
      if (url.includes('metadata.abc123.js')) {
        return ok({ status: 200, text: META_JS, lastModified: null })
      }
      if (url.includes('theme.def456.js')) {
        return ok({ status: 200, text: THEME_JS, lastModified: null })
      }
      if (url.includes('@localSearchIndex.idx1.js')) {
        return ok({ status: 200, text: LOADER_JS, lastModified: null })
      }
      if (url.includes('@localSearchIndexroot.root9.js')) {
        return ok({ status: 200, text: ROOT_CHUNK, lastModified: null })
      }
      return ok({ status: 200, text: VP_PAGE, lastModified: null })
    })

    const cache = memoryCache()
    const service = createDevDocsService({
      fetch,
      cache,
      favorites: createDocFavorites(createMemoryStore<FavoritesFile>(emptyFavorites()), () => 1),
      logger
    })

    const p1 = await service.page('new-api', '/api/ModAPI-Beta/gengxinxinxi/3.11.html')
    expect(p1.kind).toBe('ok')
    // 搜索索引尚未触发下载
    expect(fetch.mock.calls.some(([u]) => u.includes('@localSearchIndex'))).toBe(false)

    // 同一哈希再次读页：零网络请求
    const pageCallsBefore = fetch.mock.calls.filter(([u]) => u.endsWith('3.11.html')).length
    const p2 = await service.page('new-api', '/api/ModAPI-Beta/gengxinxinxi/3.11.html')
    expect(p2.kind).toBe('ok')
    expect(fetch.mock.calls.filter(([u]) => u.endsWith('3.11.html')).length).toBe(pageCallsBefore)

    // 首次搜索才懒加载 MiniSearch 索引
    const s = await service.search('RenderDragon', 'new-api')
    expect(s.kind).toBe('ok')
    if (s.kind === 'ok') {
      expect(s.value.results[0]?.title).toBe('3.11 更新日志')
    }
    expect(fetch.mock.calls.filter(([u]) => u.includes('@localSearchIndexroot')).length).toBe(1)

    service.dispose?.()
  })
})
