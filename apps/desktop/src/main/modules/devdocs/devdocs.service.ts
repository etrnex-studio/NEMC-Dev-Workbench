import { fail, isOk, ok, type Result } from '@workbench/shared'
import {
  isNewDocsSection,
  type DocCatalogView,
  type DocFavorite,
  type DocPageEntry,
  type DocPageView,
  type DocsSection,
  type DocTextSearchView,
  type LegacyDocsSection,
  type NewDocsSection
} from '../../../shared/dto/devdocs'
import type { PublicFetch } from '../../infra/public-fetch'
import type { Logger } from '../../infra/logger'
import { buildCatalog } from './devdocs.catalog'
import type { DocsCache } from './devdocs.cache'
import type { DocFavorites } from './devdocs.favorites'
import { pageToMarkdown } from './devdocs.markdown'
import { createNewdevTextSearch } from './devdocs.newdev-search'
import {
  buildNewdevCatalog,
  findNewdevAssets,
  NEWDEV_ENTRY_URL,
  newdevPageUrl,
  parseNewdevMetadata,
  type NewdevCatalogBuilt,
  type NewdevEntryAssets,
  type NewdevMetadata
} from './devdocs.newdev-site'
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
  dispose?(): void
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
const NEWDEV_CATALOG_FORMAT = 1
const PAGE_FORMAT = 2
const CATALOG_TTL_MS = 5 * 60_000

/** 旧版目录按 app.js 地址（含哈希）缓存：地址不变就不再下载与解析。 */
async function legacySiteCatalog(
  deps: DevDocsDeps,
  section: LegacyDocsSection,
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

interface NewdevState {
  entry: { readonly at: number; readonly assets: NewdevEntryAssets; readonly stale: boolean } | null
  meta: { readonly version: string; readonly data: NewdevMetadata } | null
  readonly pageHashes: Map<NewDocsSection, Readonly<Record<string, string>>>
}

async function loadNewdevEntry(
  load: ReturnType<typeof createLoader>,
  state: NewdevState,
  now: () => number
): Promise<{ readonly assets: NewdevEntryAssets; readonly stale: boolean }> {
  if (state.entry && now() - state.entry.at < CATALOG_TTL_MS) {
    return { assets: state.entry.assets, stale: state.entry.stale }
  }
  const index = await load(NEWDEV_ENTRY_URL, 'index:newdev', (html) =>
    JSON.stringify(findNewdevAssets(html))
  )
  const assets = JSON.parse(index.text) as NewdevEntryAssets | null
  if (!assets) throw new Error('新版文档站入口结构已变化')
  state.entry = { at: now(), assets, stale: index.stale }
  return { assets, stale: index.stale }
}

async function loadNewdevMetadata(
  deps: DevDocsDeps,
  assets: NewdevEntryAssets,
  state: NewdevState
): Promise<NewdevMetadata> {
  if (state.meta?.version === assets.version) return state.meta.data
  const got = await deps.fetch(assets.metadataUrl)
  if (!isOk(got)) throw new Error(got.message)
  if (got.value.status !== 200) throw new Error(`HTTP ${got.value.status}`)
  const data = parseNewdevMetadata(got.value.text)
  state.meta = { version: assets.version, data }
  return data
}

async function newdevSiteCatalog(
  deps: DevDocsDeps,
  input: {
    readonly section: NewDocsSection
    readonly assets: NewdevEntryAssets
    readonly state: NewdevState
  }
): Promise<NewdevCatalogBuilt> {
  const { section, assets, state } = input
  const key = `catalog:newdev:${NEWDEV_CATALOG_FORMAT}:${section}:${assets.version}`
  const cached = await deps.cache.get(key)
  if (cached) return JSON.parse(cached.text) as NewdevCatalogBuilt
  const meta = await loadNewdevMetadata(deps, assets, state)
  const built = buildNewdevCatalog(section, meta)
  await deps.cache.set(key, { text: JSON.stringify(built), lastModified: null })
  return built
}

/** 读取单页正文并转换成 Markdown；新版命中页级内容哈希缓存时零网络请求。 */
async function loadPageView(
  deps: DevDocsDeps,
  load: ReturnType<typeof createLoader>,
  input: { readonly section: DocsSection; readonly entry: DocPageEntry; readonly hash?: string }
): Promise<Result<DocPageView>> {
  const { section, entry, hash } = input
  const isNew = isNewDocsSection(section)
  const url = isNew ? newdevPageUrl(entry.path) : pageUrl(entry.path)
  const key = isNew
    ? hash
      ? `page:newdev:${PAGE_FORMAT}:${url}:${hash}`
      : `page:newdev:${PAGE_FORMAT}:${url}`
    : `page:${PAGE_FORMAT}:${url}`
  try {
    const hit = isNew && hash ? await deps.cache.get(key) : null
    const loaded = hit
      ? { text: hit.text, lastModified: hit.lastModified, stale: false }
      : await load(url, key, (html) => {
          const markdown = pageToMarkdown(html, url)
          if (markdown === null) throw new Error('页面中没有正文')
          return markdown
        })
    return ok({
      section,
      path: entry.path,
      title: entry.title,
      markdown: loaded.text,
      sourceUrl: url,
      lastModified: loaded.lastModified,
      stale: loaded.stale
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

type CatalogMemo = Map<DocsSection, { readonly at: number; readonly view: DocCatalogView }>

async function finalizeCatalogView(
  deps: DevDocsDeps,
  memo: CatalogMemo,
  input: {
    readonly section: DocsSection
    readonly body: CatalogBody
    readonly version: string
    readonly stale: boolean
    readonly now: () => number
  }
): Promise<DocCatalogView> {
  const { section, body, version, stale, now } = input
  const previous = (await deps.cache.get(`version:${section}`))?.text
  await deps.cache.set(`version:${section}`, { text: version, lastModified: null })
  const updated = Boolean(previous && previous !== version)
  const view: DocCatalogView = { section, ...body, version, updated, stale }
  memo.set(section, { at: now(), view })
  if (!stale) await deps.favorites.prune(section, view.pages)
  return view
}

async function fetchLegacyCatalog(
  deps: DevDocsDeps,
  load: ReturnType<typeof createLoader>,
  ctx: {
    readonly section: LegacyDocsSection
    readonly memo: CatalogMemo
    readonly now: () => number
  }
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
    const body = await legacySiteCatalog(deps, section, app.url)
    return ok(
      await finalizeCatalogView(deps, memo, {
        section,
        body,
        version: app.version,
        stale: index.stale,
        now
      })
    )
  } catch (error) {
    return unavailable(error)
  }
}

async function fetchNewdevCatalog(
  deps: DevDocsDeps,
  load: ReturnType<typeof createLoader>,
  ctx: {
    readonly section: NewDocsSection
    readonly memo: CatalogMemo
    readonly now: () => number
    readonly newdev: NewdevState
  }
): Promise<Result<DocCatalogView>> {
  const { section, memo, now, newdev } = ctx
  try {
    const { assets, stale } = await loadNewdevEntry(load, newdev, now)
    const known = memo.get(section)?.view
    if (known?.version === assets.version) {
      const refreshed = { ...known, stale, updated: false }
      memo.set(section, { at: now(), view: refreshed })
      return ok(refreshed)
    }
    const built = await newdevSiteCatalog(deps, { section, assets, state: newdev })
    newdev.pageHashes.set(section, built.pageHashes)
    return ok(
      await finalizeCatalogView(deps, memo, {
        section,
        body: { tree: built.tree, pages: built.pages },
        version: assets.version,
        stale,
        now
      })
    )
  } catch (error) {
    return unavailable(error)
  }
}

function createDocsSearchRouter(input: {
  readonly deps: DevDocsDeps
  readonly load: ReturnType<typeof createLoader>
  readonly now: () => number
  readonly newdev: NewdevState
  readonly cachedOrLoad: (s: DocsSection) => Promise<Result<DocCatalogView>>
}) {
  const legacySearch = createTextSearch({
    fetch: input.deps.fetch,
    catalog: (s) => input.cachedOrLoad(s)
  })
  const newdevSearch = createNewdevTextSearch({
    fetch: input.deps.fetch,
    cache: input.deps.cache,
    loadEntryAssets: async () =>
      (await loadNewdevEntry(input.load, input.newdev, input.now)).assets,
    catalog: (s) => input.cachedOrLoad(s)
  })
  return {
    search: (keyword: string, section: DocsSection | null): Promise<Result<DocTextSearchView>> =>
      section === null || isNewDocsSection(section)
        ? newdevSearch.search(keyword, section)
        : legacySearch(keyword, section),
    dispose: () => newdevSearch.dispose()
  }
}

/** 开发文档：同时支持新版 VitePress（页级哈希缓存 + 懒加载全文索引）与旧版 VuePress 归档。 */
export function createDevDocsService(deps: DevDocsDeps): DevDocsService {
  const load = createLoader(deps)
  const now = deps.now ?? Date.now
  const memo: CatalogMemo = new Map()
  const inflight = new Map<DocsSection, Promise<Result<DocCatalogView>>>()
  const newdev: NewdevState = { entry: null, meta: null, pageHashes: new Map() }

  function catalog(section: DocsSection): Promise<Result<DocCatalogView>> {
    const cached = memo.get(section)
    if (cached && now() - cached.at < CATALOG_TTL_MS) {
      return Promise.resolve(ok({ ...cached.view, updated: false }))
    }
    const pending = inflight.get(section)
    if (pending) return pending
    const task = (
      isNewDocsSection(section)
        ? fetchNewdevCatalog(deps, load, { section, memo, now, newdev })
        : fetchLegacyCatalog(deps, load, { section, memo, now })
    ).finally(() => inflight.delete(section))
    inflight.set(section, task)
    return task
  }

  async function page(section: DocsSection, path: string): Promise<Result<DocPageView>> {
    const list = await catalog(section)
    if (!isOk(list)) return list
    const entry = list.value.pages.find((p) => p.path === path)
    if (!entry) return fail('invalid', '目录中没有这一页', { code: 'docs_not_found' })
    const hash = isNewDocsSection(section)
      ? newdev.pageHashes.get(section)?.[entry.path]
      : undefined
    return loadPageView(deps, load, { section, entry, hash })
  }

  const cachedOrLoad = async (s: DocsSection) => {
    const known = memo.get(s)
    return known ? ok(known.view) : catalog(s)
  }
  const searchRouter = createDocsSearchRouter({ deps, load, now, newdev, cachedOrLoad })

  return {
    catalog,
    page,
    search: searchRouter.search,
    favorites: async () => ok(await deps.favorites.list()),
    favorite: (section, path, on) => setFavorite(deps.favorites, catalog, { section, path, on }),
    dispose: searchRouter.dispose
  }
}
