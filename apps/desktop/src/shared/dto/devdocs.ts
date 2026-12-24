/** 开发文档（官网新版 /newdev/docs 与旧版归档 /dev/mcmanual/mc-dev）：目录与正文。正文是主进程转换好的 Markdown。 */
export const DOCS_NEW_SECTIONS = ['new-guide', 'new-mcguide', 'new-api'] as const
export const DOCS_LEGACY_SECTIONS = ['mcguide', 'mcdocs', 'mconline'] as const
export const DOCS_ALL_SECTIONS = [...DOCS_NEW_SECTIONS, ...DOCS_LEGACY_SECTIONS] as const

export type NewDocsSection = (typeof DOCS_NEW_SECTIONS)[number]
export type LegacyDocsSection = (typeof DOCS_LEGACY_SECTIONS)[number]
export type DocsSection = NewDocsSection | LegacyDocsSection
export type DocsSource = 'newdev' | 'legacy'

export const isNewDocsSection = (section: DocsSection): section is NewDocsSection =>
  (DOCS_NEW_SECTIONS as readonly string[]).includes(section)

export const docsSourceOf = (section: DocsSection): DocsSource =>
  isNewDocsSection(section) ? 'newdev' : 'legacy'

interface DocHeader {
  readonly level: number
  readonly title: string
}

/** 目录树节点：path 为空表示分组。 */
export interface DocTreeNode {
  readonly title: string
  readonly path: string | null
  readonly children: readonly DocTreeNode[]
}

export interface DocPageEntry {
  /** 站内路径，例如 /mcdocs/1-ModAPI/%E6%8E%A5%E5%8F%A3/…html。 */
  readonly path: string
  readonly title: string
  readonly headers: readonly DocHeader[]
}

export interface DocCatalogView {
  readonly section: DocsSection
  readonly tree: readonly DocTreeNode[]
  readonly pages: readonly DocPageEntry[]
  /** 站点版本（app.js 的哈希）；与上次不同说明官网发布了新版本。 */
  readonly version: string
  readonly updated: boolean
  /** 读取失败、使用的是缓存。 */
  readonly stale: boolean
}

/** 收藏的文档：按部分与站内路径定位；官网删掉这一页后在读取目录时自动清除。 */
export interface DocFavorite {
  readonly section: DocsSection
  readonly path: string
  readonly title: string
  readonly addedAt: number
}

export interface DocPageView {
  readonly section: DocsSection
  readonly path: string
  readonly title: string
  readonly markdown: string
  readonly sourceUrl: string
  readonly lastModified: string | null
  readonly stale: boolean
}

/** 全文搜索在一页中的一处命中：一行片段与其中关键词的位置。 */
export interface DocTextHit {
  readonly snippet: string
  /** 关键词在片段中的位置：[起点, 终点)。 */
  readonly marks: readonly (readonly [number, number])[]
  /** 关键词在这一页中第几次出现（从 1 开始），打开页面后据此跳到这一处。 */
  readonly occurrence: number
  /** 命中在标题里。 */
  readonly heading: boolean
}

/** 全文搜索命中的一页：对到目录中的页面，trail 为它在目录树中的上级分组。 */
export interface DocTextResult {
  readonly section: DocsSection
  readonly path: string
  readonly title: string
  readonly trail: readonly string[]
  /** 按在页面中出现的顺序取前几处。 */
  readonly hits: readonly DocTextHit[]
  readonly hitCount: number
}

/** 全文搜索（官网文档站自带的搜索接口）：关键词不区分大小写、整体匹配。 */
export interface DocTextSearchView {
  readonly keyword: string
  /** 为空表示三部分都搜。 */
  readonly section: DocsSection | null
  readonly results: readonly DocTextResult[]
  /** 命中的页面总数；results 只取前面一部分。 */
  readonly total: number
  /** 官网上同一搜索的结果页。 */
  readonly sourceUrl: string
}
