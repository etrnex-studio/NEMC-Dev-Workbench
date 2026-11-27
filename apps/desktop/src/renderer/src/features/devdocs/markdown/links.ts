/** 正文里的链接：站内文档在工作台内打开，本页锚点就地滚动，其他 https 链接交给系统浏览器。 */
import type { DocsSection } from '../../../../../shared/dto/devdocs'

const DOCS_ROOT = 'https://mc.163.com/dev/mcmanual/mc-dev/'
export const DOCS_SECTIONS: readonly DocsSection[] = ['mcguide', 'mcdocs', 'mconline']

export type DocLink =
  | {
      readonly kind: 'doc'
      readonly section: DocsSection
      readonly path: string
      readonly anchor: string | null
    }
  | { readonly kind: 'anchor'; readonly anchor: string }
  | { readonly kind: 'external'; readonly url: string }

const decode = (text: string): string => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

export function classifyLink(href: string): DocLink | null {
  if (href.startsWith('#')) return { kind: 'anchor', anchor: decode(href.slice(1)) }
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }
  const anchor = url.hash ? decode(url.hash.slice(1)) : null
  const rest = url.href.startsWith(DOCS_ROOT) ? url.href.slice(DOCS_ROOT.length - 1) : null
  const section = DOCS_SECTIONS.find((s) => rest?.startsWith(`/${s}/`))
  if (rest && section) {
    return { kind: 'doc', section, path: rest.replace(/[?#].*$/, ''), anchor }
  }
  return url.protocol === 'https:' || url.protocol === 'http:'
    ? { kind: 'external', url: url.href }
    : null
}
