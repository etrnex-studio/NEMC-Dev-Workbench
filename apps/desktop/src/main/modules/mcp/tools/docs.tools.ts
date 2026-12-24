/** 开发文档：在线读取网易我的世界开发者官网（mc.163.com）的目录与正文，按标题检索或经官网接口全文检索。 */
import { z } from 'zod'
import { isOk, mapOk, ok } from '@workbench/shared'
import {
  DOCS_ALL_SECTIONS,
  DOCS_NEW_SECTIONS,
  type DocCatalogView,
  type DocPageEntry,
  type DocsSection
} from '../../../../shared/dto/devdocs'
import { defineTool } from './define'

/** 何时用这组工具：已有离线文档索引时优先用它，这里给最新的官网原文。 */
const WHEN =
  '在线读取官网，较慢。如果已连接 mcdk-assistant，接口与教程的检索优先用它的 minecraft_docs；需要官网最新的原文、更完整的上下文或它没有收录的内容时再用这里。'

const section = z
  .enum(DOCS_ALL_SECTIONS)
  .describe(
    '新版文档：new-guide（新版开发指南）、new-mcguide（新版官方文档）、new-api（新版 API 参考，含 ModAPI 3.10、ModAPI-Beta 3.11、Apollo、PresetAPI、ShaderSDK）；旧版归档：mcguide、mcdocs、mconline'
  )

interface Hit {
  readonly section: DocsSection
  readonly path: string
  readonly title: string
  readonly headers: readonly string[]
  readonly score: number
}

/** 每个词都要出现在标题或小标题里；标题里出现的词得分更高。 */
function hitOf(sectionName: DocsSection, page: DocPageEntry, terms: readonly string[]): Hit | null {
  const title = page.title.toLowerCase()
  const headers = page.headers.map((h) => h.title)
  const lowered = headers.map((h) => h.toLowerCase())
  let score = 0
  for (const term of terms) {
    if (title.includes(term)) score += 3
    else if (lowered.some((h) => h.includes(term))) score += 1
    else return null
  }
  const matched = headers.filter((_h, i) => terms.some((t) => lowered[i]?.includes(t)))
  return {
    section: sectionName,
    path: page.path,
    title: page.title,
    headers: matched.slice(0, 8),
    score
  }
}

const searchIn = (catalog: DocCatalogView, terms: readonly string[]): Hit[] =>
  catalog.pages.flatMap((page) => hitOf(catalog.section, page, terms) ?? [])

export const docsSearch = defineTool({
  name: 'docs_search',
  group: 'docs',
  risk: 'read',
  title: '检索开发文档',
  description: `按关键词检索网易我的世界开发者官网文档的页面标题与小标题（例如接口名 GetEngineCompFactory、事件名、概念），返回 section 与 path，再用 docs_read 读正文。只出现在正文里的内容用 docs_search_text。${WHEN}`,
  input: {
    query: z.string().trim().min(1).max(100).describe('关键词，多个词用空格分开（每个词都要命中）'),
    section: section.optional().describe('只在这一部分里找；省略时默认搜新版文档三部分'),
    limit: z.number().int().min(1).max(50).default(15)
  },
  async run(args, { call }) {
    const terms = args.query.toLowerCase().split(/\s+/).filter(Boolean)
    const sections = args.section ? [args.section] : DOCS_NEW_SECTIONS
    const catalogs = await Promise.all(
      sections.map(async (name) => ({
        name,
        catalog: await call('devdocs:catalog', { section: name })
      }))
    )
    const hits: Hit[] = []
    const stale: DocsSection[] = []
    for (const { name, catalog } of catalogs) {
      if (!isOk(catalog)) return catalog
      if (catalog.value.stale) stale.push(name)
      hits.push(...searchIn(catalog.value, terms))
    }
    hits.sort((a, b) => b.score - a.score)
    return ok({
      results: hits.slice(0, args.limit).map(({ score: _score, ...hit }) => hit),
      total: hits.length,
      offlineSections: stale
    })
  }
})

export const docsSearchText = defineTool({
  name: 'docs_search_text',
  group: 'docs',
  risk: 'read',
  title: '全文检索开发文档',
  description: `在官网开发文档正文中查找关键词（例如参数名、配置键、报错文字、示例代码片段），返回命中的页面（section、path、标题、目录位置、命中次数）与片段，再用 docs_read 读全文。新版文档（默认）按词元检索且不区分大小写，旧版归档经旧站接口按整体子串匹配。只查标题时 docs_search 更快。${WHEN}`,
  input: {
    keyword: z.string().trim().min(1).max(64).describe('要在正文中查找的关键词'),
    section: section.optional().describe('只在这一部分里找；省略时默认搜新版文档全站'),
    limit: z.number().int().min(1).max(50).default(10)
  },
  run: async (args, { call }) =>
    mapOk(
      await call('devdocs:search', { keyword: args.keyword, section: args.section ?? null }),
      (view) => ({
        results: view.results.slice(0, args.limit).map((r) => ({
          section: r.section,
          path: r.path,
          title: r.title,
          location: r.trail.join(' / '),
          hitCount: r.hitCount,
          snippets: r.hits.map((h) => h.snippet)
        })),
        total: view.total
      })
    )
})

export const docsRead = defineTool({
  name: 'docs_read',
  group: 'docs',
  risk: 'read',
  title: '读取开发文档',
  description: `读取官网文档一页的正文（Markdown）。正文较长时分段返回：用返回的 nextOffset 继续读。${WHEN}`,
  input: {
    section,
    path: z
      .string()
      .startsWith('/')
      .max(1000)
      .describe('docs_search 或 docs_search_text 返回的 path'),
    offset: z.number().int().min(0).default(0),
    maxChars: z.number().int().min(1000).max(60_000).default(20_000)
  },
  run: async (args, { call }) =>
    mapOk(await call('devdocs:page', { section: args.section, path: args.path }), (page) => {
      const end = Math.min(page.markdown.length, args.offset + args.maxChars)
      return {
        title: page.title,
        sourceUrl: page.sourceUrl,
        lastModified: page.lastModified,
        offline: page.stale,
        markdown: page.markdown.slice(args.offset, end),
        nextOffset: end < page.markdown.length ? end : null,
        totalChars: page.markdown.length
      }
    })
})
