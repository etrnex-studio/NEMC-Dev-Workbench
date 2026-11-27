import { describe, expect, it, vi } from 'vitest'
import { fail, ok } from '@workbench/shared'
import type { DocCatalogView } from '../../../shared/dto/devdocs'
import type { PublicFetch } from '../../infra/public-fetch'
import {
  createTextSearch,
  groupHits,
  indexCatalog,
  parseSearchResponse,
  searchPageUrl,
  searchUrl,
  snippetOf
} from './devdocs.search'

const ROOT = 'https://mc.163.com/dev/mcmanual/mc-dev'
const ENTITY = `/mcdocs/1-ModAPI/${encodeURI('接口/实体/实体类型')}.html`
const INDEX = `/mcdocs/1-ModAPI/${encodeURI('接口/Api索引表')}.html`

const catalog: DocCatalogView = {
  section: 'mcdocs',
  version: 'v1',
  updated: false,
  stale: false,
  pages: [
    { path: ENTITY, title: '实体类型', headers: [] },
    { path: INDEX, title: 'API索引表', headers: [] }
  ],
  tree: [
    {
      title: 'ModAPI',
      path: null,
      children: [
        {
          title: '接口',
          path: INDEX,
          children: [
            { title: '实体', path: null, children: [{ title: '类型', path: ENTITY, children: [] }] }
          ]
        }
      ]
    }
  ]
}

/** 与接口同形的响应：url 为未编码的地址，text 为 Markdown 源文的一段。 */
const response = (data: unknown[], code = 200) =>
  JSON.stringify({ code, msg: code === 200 ? '成功' : '参数错误', data })

const hit = (docIndex: number, page: string, text: string, isTitle = false) => ({
  docIndex,
  isTitle,
  path: `API文档/${page}`,
  text,
  title: page.split('/').pop(),
  url: `${ROOT}/mcdocs/1-ModAPI/${page}.html`,
  videoUrl: ''
})

const HITS = [
  hit(1, '接口/Api索引表', '   GetEngineType '),
  hit(5, '接口/实体/实体类型', 'y = comp.GETENGINETYPE()'),
  hit(1, '接口/实体/实体类型', '# GetEngineType ', true),
  hit(2, '接口/实体/实体类型', 'comp.GetEngineType()'),
  hit(3, '接口/实体/实体类型', 'comp.GetEngineType()'),
  hit(4, '接口/实体/实体类型', 'x &amp;&amp; comp.GetEngineTypeStr()'),
  hit(1, '接口/不在目录中', 'GetEngineType')
]

describe('全文搜索：接口与解析', () => {
  it('部分对应接口的 type，关键词经过编码', () => {
    expect(searchUrl('实体 类型', 'mcdocs')).toBe(
      'https://s2.game.163.com/e324f50669ae0295/search?key=%E5%AE%9E%E4%BD%93+%E7%B1%BB%E5%9E%8B&type=1&searchType=0'
    )
    expect(searchUrl('a', null)).toContain('&type=0&')
    expect(searchUrl('a', 'mconline')).toContain('&type=3&')
    expect(searchPageUrl('创建 实体', 'mcguide')).toBe(
      'https://mc.163.com/dev/search.html?pageType=2&query=%E5%88%9B%E5%BB%BA%20%E5%AE%9E%E4%BD%93'
    )
  })

  it('跳过格式不对的命中；接口报错或外层格式不对时抛错', () => {
    expect(parseSearchResponse(response([HITS[0], { docIndex: 'x' }]))).toHaveLength(1)
    expect(parseSearchResponse(JSON.stringify({ code: 200, msg: '成功', data: null }))).toEqual([])
    expect(() => parseSearchResponse(response([], 500))).toThrow('接口返回 500：参数错误')
    expect(() => parseSearchResponse('{"data":[]}')).toThrow('响应格式无法识别')
    expect(() => parseSearchResponse('<html>')).toThrow()
  })

  it('片段去掉标题记号与 HTML 实体，长文本截取命中附近，关键词位置不区分大小写', () => {
    expect(snippetOf('# GetEngineType ', 'getenginetype')).toEqual({
      snippet: 'GetEngineType',
      marks: [[0, 13]]
    })
    expect(snippetOf('a &lt;= 30 &amp; <b>粒子</b>', '粒子')).toEqual({
      snippet: 'a <= 30 & 粒子',
      marks: [[10, 12]]
    })
    const long = snippetOf(`${'前'.repeat(80)}粒子${'后'.repeat(200)}`, '粒子')
    expect(long.snippet.startsWith('…')).toBe(true)
    expect(long.snippet.endsWith('…')).toBe(true)
    expect(long.snippet.length).toBe(122)
    expect(long.marks).toEqual([[31, 33]])
  })
})

describe('全文搜索：结果整理', () => {
  const pages: Parameters<typeof indexCatalog>[1] = new Map()
  indexCatalog(catalog, pages)

  it('按页分组并对到目录中的编码路径；目录树中的上级分组作为位置', () => {
    const results = groupHits(parseSearchResponse(response(HITS)), 'GetEngineType', pages)
    expect(results.map((r) => [r.path, r.title, r.trail, r.hitCount])).toEqual([
      [ENTITY, '实体类型', ['ModAPI', '接口', '实体'], 5],
      [INDEX, 'API索引表', ['ModAPI'], 1]
    ])
  })

  it('每页按出现顺序取前三处，重复的片段只留一处，标题命中带标记', () => {
    const [entity] = groupHits(parseSearchResponse(response(HITS)), 'GetEngineType', pages)
    expect(entity?.hits).toEqual([
      { snippet: 'GetEngineType', marks: [[0, 13]], occurrence: 1, heading: true },
      { snippet: 'comp.GetEngineType()', marks: [[5, 18]], occurrence: 2, heading: false },
      {
        snippet: 'x && comp.GetEngineTypeStr()',
        marks: [[10, 23]],
        occurrence: 4,
        heading: false
      }
    ])
  })

  it('页面标题含关键词的排在最前', () => {
    const titled = groupHits(
      parseSearchResponse(response([hit(2, '接口/实体/实体类型', '索引'), HITS[0]])),
      '索引',
      pages
    )
    expect(titled.map((r) => r.path)).toEqual([INDEX, ENTITY])
  })
})

describe('全文搜索：请求与缓存', () => {
  const setup = (fetch: PublicFetch) => {
    let time = 0
    const search = createTextSearch({
      fetch,
      catalog: async () => ok(catalog),
      now: () => time
    })
    return { search, advance: (ms: number) => (time += ms) }
  }

  it('几分钟内同一关键词只请求一次，过期后重新请求', async () => {
    const fetch = vi.fn<PublicFetch>(async () =>
      ok({ status: 200, text: response(HITS), lastModified: null })
    )
    const { search, advance } = setup(fetch)
    const first = await search('GetEngineType', 'mcdocs')
    expect(first).toMatchObject({ kind: 'ok', value: { total: 2, section: 'mcdocs' } })
    await search('GetEngineType', 'mcdocs')
    expect(fetch).toHaveBeenCalledTimes(1)
    advance(10 * 60_000)
    await search('GetEngineType', 'mcdocs')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('网络失败与非 200 时给出失败码，不缓存', async () => {
    const offline = setup(async () => fail('unknown', '网络请求失败', { code: 'network' }))
    expect(await offline.search('a', null)).toMatchObject({
      kind: 'unknown',
      code: 'docs_search_unavailable',
      params: { reason: '网络请求失败' }
    })
    const broken = setup(async () => ok({ status: 502, text: '', lastModified: null }))
    expect(await broken.search('a', 'mcdocs')).toMatchObject({
      code: 'docs_search_unavailable',
      params: { reason: 'HTTP 502' }
    })
  })
})
