/**
 * 新版开发者文档站（mc.163.com/newdev/docs/，VitePress 构建）的元数据与目录适配器。
 * 入口 HTML 引用 metadata.<hash>.js，内含标准 JSON 的 __VP_HASH_MAP__ 与 __VP_SITE_DATA__。
 */
import type { DocPageEntry, DocTreeNode, NewDocsSection } from '../../../shared/dto/devdocs'

export const NEWDEV_DOCS_ROOT = 'https://mc.163.com/newdev/docs'
export const NEWDEV_ENTRY_URL = `${NEWDEV_DOCS_ROOT}/`
export const NEWDEV_ASSETS_PREFIX = 'https://nie.res.netease.com/mc/pc/gw/'

const SECTION_PREFIX: Readonly<Record<NewDocsSection, string>> = {
  'new-guide': '/guide/',
  'new-mcguide': '/mcguide/',
  'new-api': '/api/'
}

const OTHER_PAGES = '其他页面'

export const newdevSectionPrefix = (section: NewDocsSection): string => SECTION_PREFIX[section]

export const newdevPageUrl = (path: string): string => `${NEWDEV_DOCS_ROOT}${path}`

const METADATA_SCRIPT =
  /https:\/\/nie\.res\.netease\.com\/mc\/pc\/gw\/[^"' )]+\/assets\/chunks\/metadata\.([0-9a-zA-Z_-]+)\.js/
const THEME_SCRIPT =
  /https:\/\/nie\.res\.netease\.com\/mc\/pc\/gw\/[^"' )]+\/assets\/chunks\/theme\.([0-9a-zA-Z_-]+)\.js/

export interface NewdevEntryAssets {
  readonly metadataUrl: string
  readonly version: string
  readonly themeUrl: string | null
}

/** 从入口页 HTML 提取 metadata.<hash>.js（用于目录与哈希表）和 theme.<hash>.js（用于懒发现搜索索引）。 */
export function findNewdevAssets(indexHtml: string): NewdevEntryAssets | null {
  const meta = indexHtml.match(METADATA_SCRIPT)
  if (!meta?.[0] || !meta[1]) return null
  const theme = indexHtml.match(THEME_SCRIPT)
  return { metadataUrl: meta[0], version: meta[1], themeUrl: theme?.[0] ?? null }
}

/** 从 JS 文本中的 JSON.parse("...") 提取并反序列化 JSON（不使用 eval/Function）。 */
function extractJsonParseString(source: string, marker: string): unknown {
  const at = source.indexOf(marker)
  if (at < 0) throw new Error(`新版文档元数据中未找到 ${marker}`)
  const start = at + marker.length
  if (source[start] !== '"') throw new Error(`新版文档元数据格式异常：${marker}`)
  let escaped = false
  for (let i = start + 1; i < source.length; i += 1) {
    const ch = source[i]
    if (escaped) {
      escaped = false
      continue
    }
    if (ch === '\\') {
      escaped = true
      continue
    }
    if (ch === '"') {
      const inner = JSON.parse(source.slice(start, i + 1)) as string
      return JSON.parse(inner) as unknown
    }
  }
  throw new Error(`新版文档元数据字符串未闭合：${marker}`)
}

export interface NewdevMetadata {
  readonly hashMap: Readonly<Record<string, string>>
  readonly sidebar: Readonly<Record<string, unknown>>
}

/** 解析 VitePress 的 metadata.<hash>.js：取出逐页内容哈希表与 sidebar 树。 */
export function parseNewdevMetadata(metaJs: string): NewdevMetadata {
  const rawHash = extractJsonParseString(metaJs, 'window.__VP_HASH_MAP__=JSON.parse(')
  const rawSite = extractJsonParseString(
    metaJs,
    'window.__VP_SITE_DATA__=deserializeFunctions(JSON.parse('
  )
  const hashMap: Record<string, string> = {}
  if (rawHash && typeof rawHash === 'object') {
    for (const [k, v] of Object.entries(rawHash as Record<string, unknown>)) {
      if (typeof v === 'string') hashMap[k] = v
    }
  }
  const site = rawSite as { themeConfig?: { sidebar?: unknown } } | null
  const sidebar =
    site?.themeConfig?.sidebar && typeof site.themeConfig.sidebar === 'object'
      ? (site.themeConfig.sidebar as Record<string, unknown>)
      : {}
  return { hashMap, sidebar }
}

/** 规范化 VitePress sidebar 中的 link（补 .html、统一斜杠）。 */
export function normalizeNewdevLink(link: string): string {
  const clean = link.replace(/[?#].*$/, '').trim()
  if (!clean.startsWith('/')) return `/${clean}`
  if (clean.endsWith('/')) return `${clean}index.html`
  return clean.endsWith('.html') ? clean : `${clean}.html`
}

/** 将站内路径（/api/ModAPI-Beta/jiekou/foo.html）映射为 VitePress hashMap 键（api_modapi-beta_jiekou_foo.md）。 */
export function newdevHashKey(path: string): string {
  return path
    .replace(/^\//, '')
    .replace(/\.html$/i, '.md')
    .replaceAll('/', '_')
    .toLowerCase()
}

interface VitePressSidebarItem {
  readonly text?: unknown
  readonly link?: unknown
  readonly items?: unknown
}

interface BuildCtx {
  readonly prefix: string
  readonly pages: DocPageEntry[]
  readonly seen: Set<string>
  readonly hashMap: Readonly<Record<string, string>>
  readonly pageHashes: Record<string, string>
}

function registerPage(ctx: BuildCtx, path: string, title: string): void {
  const key = path.toLowerCase()
  if (ctx.seen.has(key)) return
  ctx.seen.add(key)
  ctx.pages.push({ path, title, headers: [] })
  const hash = ctx.hashMap[newdevHashKey(path)]
  if (hash) ctx.pageHashes[path] = hash
}

function resolveSidebarLink(rawLink: unknown, label: string, ctx: BuildCtx): string | null {
  if (typeof rawLink !== 'string' || !rawLink.startsWith('/')) return null
  const normalized = normalizeNewdevLink(rawLink)
  if (!normalized.startsWith(ctx.prefix)) return null
  const fallback =
    normalized
      .split('/')
      .at(-1)
      ?.replace(/\.html$/, '') ?? ''
  registerPage(ctx, normalized, label || fallback)
  return normalized
}

function walkVitePressItem(raw: unknown, ctx: BuildCtx): DocTreeNode[] {
  if (!raw || typeof raw !== 'object') return []
  const item = raw as VitePressSidebarItem
  const label = typeof item.text === 'string' ? item.text.trim() : ''
  const nested = Array.isArray(item.items)
    ? item.items.flatMap((child) => walkVitePressItem(child, ctx))
    : []
  const linkPath = resolveSidebarLink(item.link, label, ctx)
  if (!linkPath && nested.length === 0) return []
  return [{ title: label || linkPath || OTHER_PAGES, path: linkPath, children: nested }]
}

export interface NewdevCatalogBuilt {
  readonly tree: DocTreeNode[]
  readonly pages: DocPageEntry[]
  /** 站内路径 → VitePress 构建期内容哈希；用于逐页精准缓存失效。 */
  readonly pageHashes: Readonly<Record<string, string>>
}

/** 按指定新版分区从 sidebar 构建目录树与页面列表。 */
export function buildNewdevCatalog(
  section: NewDocsSection,
  meta: NewdevMetadata
): NewdevCatalogBuilt {
  const prefix = SECTION_PREFIX[section]
  const rawBranch = meta.sidebar[prefix]
  const items = Array.isArray(rawBranch)
    ? rawBranch
    : rawBranch &&
        typeof rawBranch === 'object' &&
        Array.isArray((rawBranch as { items?: unknown }).items)
      ? (rawBranch as { items: unknown[] }).items
      : []
  const ctx: BuildCtx = {
    prefix,
    pages: [],
    seen: new Set(),
    hashMap: meta.hashMap,
    pageHashes: {}
  }
  const tree = items.flatMap((item) => walkVitePressItem(item, ctx))
  return { tree, pages: ctx.pages, pageHashes: ctx.pageHashes }
}
