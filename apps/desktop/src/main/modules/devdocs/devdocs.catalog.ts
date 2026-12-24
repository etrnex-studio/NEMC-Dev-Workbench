/** 目录：按站点 sidebar 的分组生成树，叶子对到 pages 的标题与小节；sidebar 没列出的页面放进“其他页面”。 */
import type { DocPageEntry, DocTreeNode, LegacyDocsSection } from '../../../shared/dto/devdocs'
import type { RawPage } from './devdocs.site'

type Lookup = ReadonlyMap<string, DocPageEntry>

const OTHER_PAGES = '其他页面'

/** sidebar 中的路径写法（未编码、可省略 .html）→ 对照用的键。 */
function keyOf(path: string): string {
  let decoded = path
  try {
    decoded = decodeURI(path)
  } catch {
    // 保持原样
  }
  return decoded
    .replace(/\.html$/, '')
    .replace(/\/$/, '/README')
    .toLowerCase()
}

const SECTION_HOME = '首页'

/** 没有标题的页面：目录首页用文件夹名，部分的根页面叫“首页”。 */
function fallbackTitle(path: string): string {
  let decoded = path
  try {
    decoded = decodeURI(path)
  } catch {
    // 保持原样
  }
  const parts = decoded
    .replace(/\.html$/, '')
    .split('/')
    .filter(Boolean)
  if (parts.length <= 1) return SECTION_HOME
  return (parts.at(-1) ?? '').replace(/^\d+-/, '')
}

function toEntry(page: RawPage): DocPageEntry {
  return {
    path: page.path,
    title: page.title?.trim() || fallbackTitle(page.path),
    headers: (page.headers ?? []).map((h) => ({ level: h.level, title: h.title }))
  }
}

interface WalkContext {
  readonly lookup: Lookup
  readonly used: Set<string>
}

function leaf(path: string, ctx: WalkContext, title?: string): DocTreeNode[] {
  const entry = ctx.lookup.get(keyOf(path))
  if (!entry) return []
  ctx.used.add(entry.path)
  return [{ title: title ?? entry.title, path: entry.path, children: [] }]
}

/** 分组：可以自带页面（path），子项为空时就当作一页。 */
function group(item: object, ctx: WalkContext): DocTreeNode[] {
  const { title, path, children } = item as { title?: unknown; path?: unknown; children?: unknown }
  const nested = walk(children, ctx)
  const self = typeof path === 'string' ? leaf(path, ctx) : []
  const label = typeof title === 'string' ? title : (self[0]?.title ?? '')
  if (!nested.length) return self.map((s) => ({ ...s, title: label }))
  return [{ title: label, path: self[0]?.path ?? null, children: nested }]
}

/** sidebar 的写法：路径字符串、[路径, 标题] 或分组对象。 */
function walkItem(item: unknown, ctx: WalkContext): DocTreeNode[] {
  if (typeof item === 'string') return leaf(item, ctx)
  if (Array.isArray(item)) {
    const [path, title] = item as unknown[]
    return typeof path === 'string'
      ? leaf(path, ctx, typeof title === 'string' ? title : undefined)
      : []
  }
  return typeof item === 'object' && item !== null ? group(item, ctx) : []
}

function walk(items: unknown, ctx: WalkContext): DocTreeNode[] {
  return Array.isArray(items) ? items.flatMap((item) => walkItem(item, ctx)) : []
}

export function buildCatalog(
  section: LegacyDocsSection,
  pages: readonly RawPage[],
  sidebar: unknown
): { tree: DocTreeNode[]; pages: DocPageEntry[] } {
  const prefix = `/${section}/`
  const entries = pages.filter((p) => p.path.startsWith(prefix)).map(toEntry)
  const lookup = new Map(entries.map((e) => [keyOf(e.path), e]))
  const used = new Set<string>()
  const config = (sidebar as Record<string, unknown> | null)?.[prefix]
  const tree = walk(config, { lookup, used })
  const rest = entries.filter((e) => !used.has(e.path))
  if (rest.length) {
    tree.push({
      title: OTHER_PAGES,
      path: null,
      children: rest.map((e) => ({ title: e.title, path: e.path, children: [] }))
    })
  }
  return { tree, pages: entries }
}
