/** 官网文档站的地址与站点数据：三部分是三个 VuePress 构建，共用 /dev/mcmanual/mc-dev/ 前缀（docs/internal/platform/dev-docs-site.md）。 */
import type { LegacyDocsSection } from '../../../shared/dto/devdocs'
import { parseLiteral } from './devdocs.literal'

const DOCS_ORIGIN = 'https://mc.163.com'
export const DOCS_ROOT = `${DOCS_ORIGIN}/dev/mcmanual/mc-dev`

export const sectionUrl = (section: LegacyDocsSection): string => `${DOCS_ROOT}/${section}/`
/** 站内路径（以 /{section}/ 开头，已编码）→ 页面地址。 */
export const pageUrl = (path: string): string => `${DOCS_ROOT}${path}`

const APP_SCRIPT = /\/dev\/mcmanual\/mc-dev\/assets\/js\/app\.([0-9a-f]+)\.js/

/** 入口页引用的 app.js：地址与哈希；哈希随官网发布变化。 */
export function findAppScript(indexHtml: string): { url: string; version: string } | null {
  const m = indexHtml.match(APP_SCRIPT)
  return m ? { url: `${DOCS_ORIGIN}${m[0]}`, version: m[1] ?? '' } : null
}

export interface RawPage {
  readonly title?: string
  readonly path: string
  readonly regularPath?: string
  readonly headers?: readonly { level: number; title: string }[]
}

function literalAfter(source: string, marker: string): unknown {
  const at = source.indexOf(marker)
  if (at < 0) throw new Error(`站点数据中没有找到 ${marker}`)
  return parseLiteral(source, at + marker.length - 1)
}

/** 从 app.js 中取出 pages 与 sidebar 两段字面量。 */
export function extractSiteData(appJs: string): { pages: RawPage[]; sidebar: unknown } {
  const pages = literalAfter(appJs, 'pages:[')
  const sidebar = literalAfter(appJs, 'sidebar:{')
  if (!Array.isArray(pages)) throw new Error('pages 不是数组')
  return {
    pages: pages.filter(
      (p): p is RawPage => typeof p === 'object' && p !== null && typeof p.path === 'string'
    ),
    sidebar
  }
}
