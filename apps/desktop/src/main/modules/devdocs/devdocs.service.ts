import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  DocCatalogView,
  DocFavorite,
  DocPageEntry,
  DocPageView,
  DocsSection,
  DocTextSearchView
} from '../../../shared/dto/devdocs'
import type { PublicFetch } from '../../infra/public-fetch'
import type { Logger } from '../../infra/logger'
import { buildCatalog } from './devdocs.catalog'
import type { DocsCache } from './devdocs.cache'
import type { DocFavorites } from './devdocs.favorites'
import { pageToMarkdown } from './devdocs.markdown'
import { createTextSearch } from './devdocs.search'
import { extractSiteData, findAppScript, pageUrl, sectionUrl } from './devdocs.site'

export interface DevDocsDeps {
  readonly fetch: PublicFetch
  readonly cache: DocsCache
  readonly logger: Logger
  readonly favorites: DocFavorites
  readonly now?: () => number
}

export interface DevDocsService {
  catalog(section: DocsSection): Promise<Result<DocCatalogView>>
  page(section: DocsSection, path: string): Promise<Result<DocPageView>>
  search(keyword: string, section: DocsSection | null): Promise<Result<DocTextSearchView>>
  favorites(): Promise<Result<DocFavorite[]>>
  favorite(section: DocsSection, path: string, on: boolean): Promise<Result<DocFavorite[]>>
}

interface Loaded {
  readonly text: string
  readonly lastModified: string | null
  readonly stale: boolean
}

const unavailable = (error: unknown) => {
  const reason = error instanceof Error ? error.message : String(error)
  return fail('unknown', `开发文档暂时无法读取：${reason}`, {
    code: 'docs_unavailable',
    params: { reason }
  })
}

/**
 * 条件请求：带上缓存的 Last-Modified，304 用缓存；200 时先转换再缓存（只缓存需要的部分）。
 * 请求失败时有缓存就用缓存并标注 stale。
 */
function createLoader({ fetch, cache, logger }: DevDocsDeps) {
  return async (url: string, key: string, transform: (text: string) => string): Promise<Loaded> => {
    const cached = await cache.get(key)
    try {
      const got = await fetch(url, cached?.lastModified)
      if (!isOk(got)) throw new Error(got.message)
      const res = got.value
      if (res.status === 304 && cached) return { ...cached, stale: false }
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`)
      const value = { text: transform(res.text), lastModified: res.lastModified }
      await cache.set(key, value)
      return { ...value, stale: false }
    } catch (error) {
      if (!cached) throw error
      logger.warn('devdocs', `读取失败，使用缓存：${url}（${String(error)}）`)
      return { ...cached, stale: true }
    }
  }
}

type CatalogBody = Pick<DocCatalogView, 'tree' | 'pages'>

// 目录与正文的缓存格式；转换规则改变时加一，让旧缓存失效
const CATALOG_FORMAT = 1
const PAGE_FORMAT = 1

/** 目录按 app.js 地址（含哈希）缓存：地址不变就不再下载与解析。 */
async function siteCatalog(
  deps: DevDocsDeps,
  section: DocsSection,
  appUrl: string
): Promise<CatalogBody> {
  const key = `catalog:${CATALOG_FORMAT}:${appUrl}`
  const cached = await deps.cache.get(key)
  if (cached) return JSON.parse(cached.text) as CatalogBody
  const got = await deps.fetch(appUrl)
  if (!isOk(got)) throw new Error(got.message)
  const res = got.value
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`)
  const data = extractSiteData(res.text)
  const body = buildCatalog(section, data.pages, data.sidebar)
  await deps.cache.set(key, { text: JSON.stringify(body), lastModified: null })
  return body
}

/** 读取一页正文并转换成 Markdown。 */
async function pageView(
  load: ReturnType<typeof createLoader>,
  section: DocsSection,
  entry: DocPageEntry
): Promise<Result<DocPageView>> {
  const url = pageUrl(entry.path)
  try {
    const loaded = await load(url, `page:${PAGE_FORMAT}:${url}`, (html) => {
      const markdown = pageToMarkdown(html, url)
      if (markdown === null) throw new Error('页面中没有正文')
      return markdown
    })
    const { text: markdown, lastModified, stale } = loaded
    return ok({
      section,
      path: entry.path,
      title: entry.title,
      markdown,
      sourceUrl: url,
      lastModified,
      stale
    })
  } catch (error) {
    return unavailable(error)
  }
}

/** 只能收藏目录中列出的页面；标题取目录里的。 */
async function setFavorite(
  favorites: DocFavorites,
  catalog: DevDocsService['catalog'],
  { section, path, on }: { section: DocsSection; path: string; on: boolean }
): Promise<Result<DocFavorite[]>> {
  if (!on) return ok(await favorites.set({ section, path, title: '' }, false))
  const list = await catalog(section)
  if (!isOk(list)) return list
  const entry = list.value.pages.find((p) => p.path === path)
  if (!entry) return fail('invalid', '目录中没有这一页', { code: 'docs_not_found' })
  return ok(await favorites.set({ section, path, title: entry.title }, true))
}

/** 内存目录缓存有效期：避免每次打开文档页都对入口 index.html 重发条件请求。 */
const CATALOG_TTL_MS = 5 * 60_000

type CatalogMemo = Map<DocsSection, { readonly at: number; readonly view: DocCatalogView }>

async function fetchSectionCatalog(
  deps: DevDocsDeps,
  load: ReturnType<typeof createLoader>,
  ctx: { readonly section: DocsSection; readonly memo: CatalogMemo; readonly now: () => number }
): Promise<Result<DocCatalogView>> {
  const { section, memo, now } = ctx
  try {
    const index = await load(sectionUrl(section), `index:${section}`, (html) =>
      JSON.stringify(findAppScript(html))
    )
    const app = JSON.parse(index.text) as ReturnType<typeof findAppScript>
    if (!app) return fail('unknown', '文档站的结构已变化，无法读取目录', { code: 'docs_changed' })
    const known = memo.get(section)?.view
    if (known?.version === app.version) {
      const refreshed = { ...known, stale: index.stale, updated: false }
      memo.set(section, { at: now(), view: refreshed })
      return ok(refreshed)
    }
    const body = await siteCatalog(deps, section, app.url)
    const previous = (await deps.cache.get(`version:${section}`))?.text
    await deps.cache.set(`version:${section}`, { text: app.version, lastModified: null })
    const updated = Boolean(previous && previous !== app.version)
    const view = { section, ...body, version: app.version, updated, stale: index.stale }
    memo.set(section, { at: now(), view })
    if (!index.stale) await deps.favorites.prune(section, view.pages)
    return ok(view)
  } catch (error) {
    return unavailable(error)
  }
}

/** 开发文档：目录按 app.js 的哈希缓存，正文按页缓存；只读取目录中列出的页面。 */
export function createDevDocsService(deps: DevDocsDeps): DevDocsService {
  const load = createLoader(deps)
  const now = deps.now ?? Date.now
  const memo: CatalogMemo = new Map()
  const inflight = new Map<DocsSection, Promise<Result<DocCatalogView>>>()

  function catalog(section: DocsSection): Promise<Result<DocCatalogView>> {
    const cached = memo.get(section)
    if (cached && now() - cached.at < CATALOG_TTL_MS) {
      return Promise.resolve(ok({ ...cached.view, updated: false }))
    }
    const pending = inflight.get(section)
    if (pending) return pending
    const task = fetchSectionCatalog(deps, load, { section, memo, now }).finally(() =>
      inflight.delete(section)
    )
    inflight.set(section, task)
    return task
  }

  async function page(section: DocsSection, path: string): Promise<Result<DocPageView>> {
    const list = await catalog(section)
    if (!isOk(list)) return list
    const entry = list.value.pages.find((p) => p.path === path)
    if (!entry) return fail('invalid', '目录中没有这一页', { code: 'docs_not_found' })
    return pageView(load, section, entry)
  }

  // 搜索只用目录对照页面：本次运行读过的目录直接用，不再发条件请求
  const search = createTextSearch({
    fetch: deps.fetch,
    catalog: async (section) => {
      const known = memo.get(section)
      return known ? ok(known.view) : catalog(section)
    }
  })

  return {
    catalog,
    page,
    search,
    favorites: async () => ok(await deps.favorites.list()),
    favorite: (section, path, on) => setFavorite(deps.favorites, catalog, { section, path, on })
  }
}
