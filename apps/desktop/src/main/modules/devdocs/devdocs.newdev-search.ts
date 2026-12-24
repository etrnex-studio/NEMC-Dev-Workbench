/**
 * 新版文档站（VitePress）全文搜索：零第三方依赖解析 MiniSearch v2 静态索引。
 * 内存护栏：首次触发新版全文搜索时才懒拉取索引并按哈希缓存在磁盘，闲置 5 分钟自动释放内存引用。
 */
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  DocCatalogView,
  DocTextHit,
  DocTextResult,
  DocTextSearchView,
  NewDocsSection
} from '../../../shared/dto/devdocs'
import { DOCS_NEW_SECTIONS } from '../../../shared/dto/devdocs'
import type { PublicFetch } from '../../infra/public-fetch'
import type { DocsCache } from './devdocs.cache'
import {
  NEWDEV_DOCS_ROOT,
  NEWDEV_ENTRY_URL,
  newdevSectionPrefix,
  normalizeNewdevLink,
  type NewdevEntryAssets
} from './devdocs.newdev-site'
import { indexCatalog, pathKey, snippetOf } from './devdocs.search'

const MAX_RESULTS = 100
const HITS_PER_PAGE = 3
const IDLE_EVICT_MS = 5 * 60_000
const PREFIX_TERM_SCAN_LIMIT = 40
const SEARCH_INDEX_CACHE_FORMAT = 1

const LOCAL_INDEX_LOADER = /assets\/chunks\/@localSearchIndex\.([0-9a-zA-Z_-]+)\.js/
const LOCAL_INDEX_ROOT = /@localSearchIndexroot\.([0-9a-zA-Z_-]+)\.js/
const FIELD_WEIGHTS: Readonly<Record<string, number>> = { '0': 4, '1': 2, '2': 1 }
const NEWDEV_PREFIX_STRIP = '/newdev/docs'

type FieldPostings = Readonly<Record<string, Readonly<Record<string, number>>>>

export interface ParsedMiniSearch {
  readonly documentIds: Readonly<Record<string, string>>
  readonly storedFields: Readonly<
    Record<string, { readonly title?: string; readonly titles?: readonly string[] }>
  >
  readonly terms: ReadonlyMap<string, FieldPostings>
}

const segmenter =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh-CN', { granularity: 'word' })
    : null

function segmentChineseRun(text: string): string[] {
  const raw = segmenter
    ? Array.from(segmenter.segment(text), (p) => p.segment).filter((s) => s.trim().length > 0)
    : text.split('')
  const out: string[] = []
  for (let i = 0; i < raw.length;) {
    const cur = raw[i] ?? ''
    const next = raw[i + 1] ?? ''
    if (cur.length === 1 && next.length === 1) {
      out.push(cur + next)
      i += 2
    } else {
      out.push(cur)
      i += 1
    }
  }
  return out
}

/** 与 VitePress 新版文档站一致的中英文分词：ASCII 小写词元 + 中文按词切分与单字双拼。 */
export function tokenizeNewdevQuery(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/[\u4e00-\u9fa5\u3400-\u4dbf]+|[a-zA-Z0-9_.#-]+/g)) {
    const s = m[0]
    if (s.charCodeAt(0) < 0x2e80) out.push(s.toLowerCase())
    else out.push(...segmentChineseRun(s))
  }
  return [...new Set(out.filter(Boolean))]
}

function readTemplateLiteral(source: string, openAt: number): string {
  let out = ''
  for (let i = openAt + 1; i < source.length; i += 1) {
    const ch = source[i]
    if (ch === '`') return out
    if (ch !== '\\') {
      out += ch
      continue
    }
    const next = source[i + 1]
    if (next === undefined) break
    if (next === '`' || next === '\\') {
      out += next
      i += 1
    } else if (next === '$' && source[i + 2] === '{') {
      out += '${'
      i += 2
    } else {
      out += `\\${next}`
      i += 1
    }
  }
  throw new Error('搜索索引模板字符串未闭合')
}

function readDoubleQuotedLiteral(source: string, openAt: number): string {
  let escaped = false
  for (let i = openAt + 1; i < source.length; i += 1) {
    const ch = source[i]
    if (escaped) {
      escaped = false
      continue
    }
    if (ch === '\\') {
      escaped = true
      continue
    }
    if (ch === '"') return JSON.parse(source.slice(openAt, i + 1)) as string
  }
  throw new Error('搜索索引字符串未闭合')
}

/** 从 VitePress 生成的 `@localSearchIndexroot.<hash>.js` 中取出 JSON 原文（正确处理模板字符串转义）。 */
export function extractMiniSearchJson(chunkJs: string): string {
  const eqAt = chunkJs.indexOf('=')
  const scanFrom = eqAt >= 0 ? eqAt + 1 : 0
  for (let i = scanFrom; i < chunkJs.length; i += 1) {
    const ch = chunkJs[i]
    if (ch === '`') return readTemplateLiteral(chunkJs, i)
    if (ch === '"') return readDoubleQuotedLiteral(chunkJs, i)
  }
  throw new Error('搜索索引格式无法识别')
}

/** 解析 MiniSearch serializationVersion=2 JSON 为轻量倒排查找表。 */
export function parseMiniSearchJson(rawJson: string): ParsedMiniSearch {
  const parsed = JSON.parse(rawJson) as {
    documentIds?: Record<string, string>
    storedFields?: Record<string, { title?: string; titles?: string[] }>
    index?: [string, FieldPostings][]
  }
  if (!parsed.documentIds || !parsed.storedFields || !Array.isArray(parsed.index)) {
    throw new Error('搜索索引结构不完整')
  }
  const terms = new Map<string, FieldPostings>()
  for (const entry of parsed.index) {
    if (Array.isArray(entry) && typeof entry[0] === 'string' && entry[1]) {
      terms.set(entry[0], entry[1])
    }
  }
  return { documentIds: parsed.documentIds, storedFields: parsed.storedFields, terms }
}

function collectTermPostings(index: ParsedMiniSearch, term: string): [FieldPostings, number][] {
  const exact = index.terms.get(term)
  const matched: [FieldPostings, number][] = exact ? [[exact, 1]] : []
  if (term.length < 2) return matched
  let scanned = 0
  for (const [k, postings] of index.terms) {
    if (k === term || !k.startsWith(term)) continue
    matched.push([postings, 0.35])
    scanned += 1
    if (scanned >= PREFIX_TERM_SCAN_LIMIT) break
  }
  return matched
}

function addFieldScores(
  docMap: Readonly<Record<string, number>>,
  meta: { readonly weight: number; readonly heading: boolean },
  scores: Map<string, { score: number; heading: boolean }>
): void {
  for (const [docId, tf] of Object.entries(docMap)) {
    const prev = scores.get(docId) ?? { score: 0, heading: false }
    prev.score += meta.weight * Math.min(tf, 6)
    if (meta.heading) prev.heading = true
    scores.set(docId, prev)
  }
}

function accumulateTerm(
  index: ParsedMiniSearch,
  term: string,
  scores: Map<string, { score: number; heading: boolean }>
): void {
  for (const [postings, scale] of collectTermPostings(index, term)) {
    for (const [fieldId, docMap] of Object.entries(postings)) {
      const weight = (FIELD_WEIGHTS[fieldId] ?? 1) * scale
      const heading = fieldId === '0' || fieldId === '1'
      addFieldScores(docMap, { weight, heading }, scores)
    }
  }
}

interface PageMeta {
  readonly section: NewDocsSection
  readonly path: string
  readonly title: string
  readonly trail: readonly string[]
}

interface PageBucket {
  readonly page: PageMeta
  score: number
  readonly hits: { readonly text: string; readonly heading: boolean }[]
}

function pagePathFromDocId(docIdUrl: string): string | null {
  const raw = docIdUrl.startsWith(NEWDEV_PREFIX_STRIP)
    ? docIdUrl.slice(NEWDEV_PREFIX_STRIP.length)
    : docIdUrl
  const noHash = raw.replace(/[?#].*$/, '')
  return noHash.startsWith('/') ? normalizeNewdevLink(noHash) : null
}

function toDocTextResult(bucket: PageBucket, keyword: string): DocTextResult {
  const shown: DocTextHit[] = []
  for (const h of bucket.hits) {
    const { snippet, marks } = snippetOf(h.text, keyword)
    if (shown.some((s) => s.snippet === snippet)) continue
    shown.push({ snippet, marks, occurrence: 1, heading: h.heading })
    if (shown.length >= HITS_PER_PAGE) break
  }
  const hits = shown.length
    ? shown
    : [{ ...snippetOf(bucket.page.title, keyword), occurrence: 1, heading: true }]
  return { ...bucket.page, hits, hitCount: Math.max(1, bucket.hits.length) }
}

const headingTrailOf = (
  stored: { readonly title?: string; readonly titles?: readonly string[] } | undefined
): string => [...(stored?.titles ?? []), stored?.title ?? ''].filter(Boolean).join(' › ')

function groupDocScores(input: {
  readonly index: ParsedMiniSearch
  readonly docScores: ReadonlyMap<string, { score: number; heading: boolean }>
  readonly allowedPrefix: string | null
  readonly pages: ReadonlyMap<string, PageMeta>
}): PageBucket[] {
  const byPage = new Map<string, PageBucket>()
  for (const [docId, info] of input.docScores) {
    const rawUrl = input.index.documentIds[docId]
    const path = rawUrl ? pagePathFromDocId(rawUrl) : null
    if (!path || (input.allowedPrefix && !path.startsWith(input.allowedPrefix))) continue
    const page = input.pages.get(pathKey(path))
    if (!page) continue
    const headingTrail = headingTrailOf(input.index.storedFields[docId])
    const group = byPage.get(page.path) ?? { page, score: 0, hits: [] }
    group.score += info.score
    if (headingTrail) group.hits.push({ text: headingTrail, heading: info.heading })
    byPage.set(page.path, group)
  }
  return [...byPage.values()]
}

/** 在已解析的 MiniSearch 索引中按关键词与分区过滤并按页汇总结果。 */
export function searchParsedMiniSearch(input: {
  readonly index: ParsedMiniSearch
  readonly keyword: string
  readonly section: NewDocsSection | null
  readonly pages: ReadonlyMap<string, PageMeta>
}): DocTextResult[] {
  const terms = tokenizeNewdevQuery(input.keyword)
  if (terms.length === 0) return []
  const docScores = new Map<string, { score: number; heading: boolean }>()
  for (const term of terms) accumulateTerm(input.index, term, docScores)
  const allowedPrefix = input.section ? newdevSectionPrefix(input.section) : null
  const needle = input.keyword.toLowerCase()
  return groupDocScores({ index: input.index, docScores, allowedPrefix, pages: input.pages })
    .sort((a, b) => {
      const aTitle = a.page.title.toLowerCase().includes(needle) ? 0 : 1
      const bTitle = b.page.title.toLowerCase().includes(needle) ? 0 : 1
      return aTitle - bTitle || b.score - a.score
    })
    .map((bucket) => toDocTextResult(bucket, input.keyword))
}

async function fetchTextStrict(fetch: PublicFetch, url: string): Promise<string> {
  const res = await fetch(url)
  if (!isOk(res)) throw new Error(res.message)
  if (res.value.status !== 200) throw new Error(`HTTP ${res.value.status}`)
  return res.value.text
}

async function resolveSearchChunkUrl(
  fetch: PublicFetch,
  assets: NewdevEntryAssets
): Promise<{ readonly url: string; readonly hash: string }> {
  if (!assets.themeUrl) throw new Error('未找到新版文档主题脚本')
  const themeJs = await fetchTextStrict(fetch, assets.themeUrl)
  const loaderMatch = themeJs.match(LOCAL_INDEX_LOADER)
  if (!loaderMatch?.[0]) throw new Error('未找到新版文档搜索索引入口')
  const cdnOrigin = assets.themeUrl.slice(0, assets.themeUrl.indexOf('assets/'))
  const loaderUrl = `${cdnOrigin}${loaderMatch[0]}`
  const loaderJs = await fetchTextStrict(fetch, loaderUrl)
  const rootMatch = loaderJs.match(LOCAL_INDEX_ROOT)
  if (!rootMatch?.[0] || !rootMatch[1]) throw new Error('未找到新版文档搜索索引分片')
  return { url: new URL(`./${rootMatch[0]}`, loaderUrl).href, hash: rootMatch[1] }
}

export interface NewdevSearchDeps {
  readonly fetch: PublicFetch
  readonly cache: DocsCache
  readonly loadEntryAssets: () => Promise<NewdevEntryAssets>
  readonly catalog: (section: NewDocsSection) => Promise<Result<DocCatalogView>>
}

interface SearchCacheState {
  activeHash: string | null
  parsed: ParsedMiniSearch | null
  inflight: Promise<ParsedMiniSearch> | null
  evictTimer: ReturnType<typeof setTimeout> | null
  disposed: boolean
}

function touchEviction(state: SearchCacheState): void {
  if (state.disposed) return
  if (state.evictTimer) clearTimeout(state.evictTimer)
  state.evictTimer = setTimeout(() => {
    state.parsed = null
    state.activeHash = null
    state.evictTimer = null
  }, IDLE_EVICT_MS)
  state.evictTimer.unref?.()
}

async function loadIndexIntoState(
  deps: NewdevSearchDeps,
  state: SearchCacheState
): Promise<ParsedMiniSearch> {
  const assets = await deps.loadEntryAssets()
  const chunk = await resolveSearchChunkUrl(deps.fetch, assets)
  if (state.parsed && state.activeHash === chunk.hash) {
    touchEviction(state)
    return state.parsed
  }
  const cacheKey = `newdev-search:${SEARCH_INDEX_CACHE_FORMAT}:${chunk.hash}`
  const cached = await deps.cache.get(cacheKey)
  const rawJson = cached
    ? cached.text
    : extractMiniSearchJson(await fetchTextStrict(deps.fetch, chunk.url))
  if (!cached && !state.disposed)
    await deps.cache.set(cacheKey, { text: rawJson, lastModified: null })
  const parsed = parseMiniSearchJson(rawJson)
  if (state.disposed) return parsed
  state.parsed = parsed
  state.activeHash = chunk.hash
  touchEviction(state)
  return parsed
}

/** 创建带懒加载、磁盘缓存与 5 分钟闲置内存自动释放的新版全文搜索器。 */
export function createNewdevTextSearch(deps: NewdevSearchDeps) {
  const state: SearchCacheState = {
    activeHash: null,
    parsed: null,
    inflight: null,
    evictTimer: null,
    disposed: false
  }

  const ensureIndex = (): Promise<ParsedMiniSearch> => {
    if (state.parsed) {
      touchEviction(state)
      return Promise.resolve(state.parsed)
    }
    state.inflight ??= loadIndexIntoState(deps, state).finally(() => void (state.inflight = null))
    return state.inflight
  }

  async function search(
    keyword: string,
    section: NewDocsSection | null
  ): Promise<Result<DocTextSearchView>> {
    const sections = section ? [section] : DOCS_NEW_SECTIONS
    const catalogs = await Promise.all(sections.map((s) => deps.catalog(s)))
    const pages = new Map<string, PageMeta>()
    for (const cat of catalogs) {
      if (!isOk(cat)) return cat
      indexCatalog(cat.value, pages as Map<string, never>)
    }
    try {
      const results = searchParsedMiniSearch({
        index: await ensureIndex(),
        keyword,
        section,
        pages
      })
      return ok({
        keyword,
        section,
        results: results.slice(0, MAX_RESULTS),
        total: results.length,
        sourceUrl: section ? `${NEWDEV_DOCS_ROOT}${newdevSectionPrefix(section)}` : NEWDEV_ENTRY_URL
      })
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      return fail('unknown', `新版文档全文搜索暂时不可用：${reason}`, {
        code: 'docs_search_unavailable',
        params: { reason }
      })
    }
  }

  return {
    search,
    dispose() {
      state.disposed = true
      if (state.evictTimer) clearTimeout(state.evictTimer)
      state.evictTimer = null
      state.parsed = null
      state.activeHash = null
    }
  }
}
