/** 全文搜索：调用文档站自带的搜索接口，命中按页分组并对到目录中的页面（docs/architecture/devdocs.md §2）。 */
import { z } from 'zod'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  DocCatalogView,
  DocsSection,
  DocTextHit,
  DocTextResult,
  DocTextSearchView,
  DocTreeNode,
  LegacyDocsSection
} from '../../../shared/dto/devdocs'
import { htmlToText } from '../../infra/html-text'
import type { PublicFetch } from '../../infra/public-fetch'
import { DOCS_ROOT } from './devdocs.site'

export const SEARCH_API = 'https://s2.game.163.com/e324f50669ae0295/search'
const SEARCH_PAGE = 'https://mc.163.com/dev/search.html'

/** 接口的 type：0 为全部；searchType 0 为全文、1 为只搜标题。 */
const SECTION_TYPE: Record<LegacyDocsSection, string> = { mcdocs: '1', mcguide: '2', mconline: '3' }
const ALL_SECTIONS = Object.keys(SECTION_TYPE) as LegacyDocsSection[]

const MAX_RESULTS = 100
const HITS_PER_PAGE = 3
const CONTEXT_BEFORE = 30
const SNIPPET_LENGTH = 120
// 同一关键词短时间内重复搜索（返回结果列表、MCP 连续调用）直接用内存中的结果
const CACHE_TTL = 5 * 60_000
const CACHE_SIZE = 20

export function searchUrl(keyword: string, section: LegacyDocsSection | null): string {
  const type = section ? SECTION_TYPE[section] : '0'
  return `${SEARCH_API}?${new URLSearchParams({ key: keyword, type, searchType: '0' }).toString()}`
}

/** 官网的搜索结果页；它按 decodeURIComponent 读取参数，空格不能写成 +。 */
export function searchPageUrl(keyword: string, section: LegacyDocsSection | null): string {
  const type = section ? SECTION_TYPE[section] : '0'
  return `${SEARCH_PAGE}?pageType=${type}&query=${encodeURIComponent(keyword)}`
}

const envelope = z.object({
  code: z.number(),
  msg: z.string().optional(),
  data: z.array(z.unknown()).nullish()
})
const rawHit = z.object({
  docIndex: z.number().int().min(1),
  isTitle: z.boolean().optional(),
  text: z.string(),
  url: z.string()
})
type RawHit = z.infer<typeof rawHit>

/** 解析接口响应：外层不对时抛错，单条命中不对时跳过。 */
export function parseSearchResponse(text: string): RawHit[] {
  const body = envelope.safeParse(JSON.parse(text))
  if (!body.success) throw new Error('响应格式无法识别')
  const { code, msg, data } = body.data
  if (code !== 200) throw new Error(`接口返回 ${code}${msg ? `：${msg}` : ''}`)
  return (data ?? []).flatMap((item) => {
    const hit = rawHit.safeParse(item)
    return hit.success ? [hit.data] : []
  })
}

/** 关键词的全部位置（不区分大小写、不重叠）。 */
function markKeyword(text: string, keyword: string): [number, number][] {
  const needle = keyword.toLowerCase()
  // 少数字符转小写后长度会变，这时按原文查找，保证位置与原文一致
  const lower = text.toLowerCase()
  const haystack = lower.length === text.length ? lower : text
  const marks: [number, number][] = []
  if (!needle) return marks
  for (
    let at = haystack.indexOf(needle);
    at !== -1;
    at = haystack.indexOf(needle, at + needle.length)
  ) {
    marks.push([at, at + needle.length])
  }
  return marks
}

/** 接口给的是 Markdown 源文中的一段（带 HTML 实体、标签与标题记号），整理成一行纯文本。 */
const cleanText = (raw: string): string =>
  htmlToText(raw)
    .replace(/\s+/g, ' ')
    .replace(/^\s*(#+|[-*>]|\d+\.)\s+/, '')
    .trim()

/** 截取第一处命中前后的一段，截掉的部分用省略号表示。 */
export function snippetOf(raw: string, keyword: string): Pick<DocTextHit, 'snippet' | 'marks'> {
  const text = cleanText(raw)
  const first = markKeyword(text, keyword)[0]?.[0] ?? 0
  const start = Math.max(0, first - CONTEXT_BEFORE)
  const end = Math.min(text.length, start + SNIPPET_LENGTH)
  const snippet = `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
  return { snippet, marks: markKeyword(snippet, keyword) }
}

interface PageRef {
  readonly section: DocsSection
  readonly path: string
  readonly title: string
  readonly trail: readonly string[]
}

const decodeSafe = (text: string): string => {
  try {
    return decodeURI(text)
  } catch {
    return text
  }
}

/** 站内路径（编码与否都可以）→ 查找用的键。 */
export const pathKey = (path: string): string =>
  decodeSafe(path.replace(/[?#].*$/, '')).toLowerCase()

/** 把一部分的目录登记进查找表：键为站内路径，值带上它在目录树中的上级分组。 */
export function indexCatalog(catalog: DocCatalogView, into: Map<string, PageRef>): void {
  const titles = new Map(catalog.pages.map((p) => [p.path, p.title]))
  const walk = (nodes: readonly DocTreeNode[], trail: readonly string[]): void => {
    for (const node of nodes) {
      const title = node.path ? titles.get(node.path) : undefined
      if (node.path && title !== undefined) {
        into.set(pathKey(node.path), { section: catalog.section, path: node.path, title, trail })
      }
      walk(node.children, [...trail, node.title])
    }
  }
  walk(catalog.tree, [])
}

function toResult(page: PageRef, hits: readonly RawHit[], keyword: string): DocTextResult {
  const shown: DocTextHit[] = []
  for (const hit of [...hits].sort((a, b) => a.docIndex - b.docIndex)) {
    const { snippet, marks } = snippetOf(hit.text, keyword)
    if (shown.some((s) => s.snippet === snippet)) continue
    shown.push({ snippet, marks, occurrence: hit.docIndex, heading: hit.isTitle === true })
    if (shown.length === HITS_PER_PAGE) break
  }
  return { ...page, hits: shown, hitCount: hits.length }
}

/** 页面标题含关键词的排最前，其次是标题里有命中的，其余保持接口的顺序。 */
function rankOf(result: DocTextResult, keyword: string): number {
  if (result.title.toLowerCase().includes(keyword.toLowerCase())) return 0
  return result.hits.some((h) => h.heading) ? 1 : 2
}

/** 命中按页分组；对不到目录的页面（目录中没有列出）不返回。 */
export function groupHits(
  hits: readonly RawHit[],
  keyword: string,
  pages: ReadonlyMap<string, PageRef>
): DocTextResult[] {
  const groups = new Map<string, { page: PageRef; hits: RawHit[] }>()
  for (const hit of hits) {
    if (!hit.url.startsWith(`${DOCS_ROOT}/`)) continue
    const page = pages.get(pathKey(hit.url.slice(DOCS_ROOT.length)))
    if (!page) continue
    const group = groups.get(page.path) ?? { page, hits: [] }
    group.hits.push(hit)
    groups.set(page.path, group)
  }
  return [...groups.values()]
    .map((g, order) => {
      const result = toResult(g.page, g.hits, keyword)
      return { result, order, rank: rankOf(result, keyword) }
    })
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map((r) => r.result)
}

interface TextSearchDeps {
  readonly fetch: PublicFetch
  readonly catalog: (section: LegacyDocsSection) => Promise<Result<DocCatalogView>>
  readonly now?: () => number
}

type TextSearch = (
  keyword: string,
  section: LegacyDocsSection | null
) => Promise<Result<DocTextSearchView>>

async function requestHits(fetch: PublicFetch, url: string): Promise<RawHit[]> {
  const got = await fetch(url)
  if (!isOk(got)) throw new Error(got.message)
  if (got.value.status !== 200) throw new Error(`HTTP ${got.value.status}`)
  return parseSearchResponse(got.value.text)
}

/** 全文搜索：先取目录（用于对照页面），再请求接口；结果在内存中保留几分钟。 */
export function createTextSearch(deps: TextSearchDeps): TextSearch {
  const now = deps.now ?? Date.now
  const memo = new Map<string, { at: number; view: DocTextSearchView }>()

  return async (keyword, section) => {
    const key = `${section ?? '*'}|${keyword}`
    const cached = memo.get(key)
    if (cached && now() - cached.at < CACHE_TTL) return ok(cached.view)
    const sections = section ? [section] : ALL_SECTIONS
    const catalogs = await Promise.all(sections.map((s) => deps.catalog(s)))
    const pages = new Map<string, PageRef>()
    for (const catalog of catalogs) {
      if (!isOk(catalog)) return catalog
      indexCatalog(catalog.value, pages)
    }
    let hits: RawHit[]
    try {
      hits = await requestHits(deps.fetch, searchUrl(keyword, section))
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      return fail('unknown', `官网搜索暂时不可用：${reason}`, {
        code: 'docs_search_unavailable',
        params: { reason }
      })
    }
    const results = groupHits(hits, keyword, pages)
    const view = {
      keyword,
      section,
      results: results.slice(0, MAX_RESULTS),
      total: results.length,
      sourceUrl: searchPageUrl(keyword, section)
    }
    memo.delete(key)
    memo.set(key, { at: now(), view })
    if (memo.size > CACHE_SIZE) memo.delete(memo.keys().next().value ?? '')
    return ok(view)
  }
}
