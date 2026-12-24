/** 正文里的链接：新版与旧版站内文档都在工作台内打开，本页锚点就地滚动，其他 https 链接交给系统浏览器。 */
import {
  DOCS_ALL_SECTIONS,
  DOCS_LEGACY_SECTIONS,
  DOCS_NEW_SECTIONS,
  docsSourceOf,
  type DocsSection,
  type NewDocsSection
} from '../../../../../shared/dto/devdocs'

const LEGACY_ROOT = 'https://mc.163.com/dev/mcmanual/mc-dev/'
const NEWDEV_ROOT = 'https://mc.163.com/newdev/docs/'
const NEWDEV_PREFIX_MAP: readonly (readonly [string, NewDocsSection])[] = [
  ['/guide/', 'new-guide'],
  ['/mcguide/', 'new-mcguide'],
  ['/api/', 'new-api']
]

export { DOCS_LEGACY_SECTIONS, DOCS_NEW_SECTIONS, docsSourceOf }
export const DOCS_SECTIONS: readonly DocsSection[] = DOCS_ALL_SECTIONS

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

function normalizeNewdevPath(rawPath: string): string {
  const clean = rawPath.replace(/[?#].*$/, '')
  if (clean.endsWith('/')) return `${clean}index.html`
  return clean.endsWith('.html') ? clean : `${clean}.html`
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
  if (url.href.startsWith(NEWDEV_ROOT)) {
    const rest = url.href.slice(NEWDEV_ROOT.length - 1)
    const matched = NEWDEV_PREFIX_MAP.find(([prefix]) => rest.startsWith(prefix))
    if (matched) {
      return { kind: 'doc', section: matched[1], path: normalizeNewdevPath(rest), anchor }
    }
  }
  if (url.href.startsWith(LEGACY_ROOT)) {
    const rest = url.href.slice(LEGACY_ROOT.length - 1)
    const section = DOCS_LEGACY_SECTIONS.find((s) => rest.startsWith(`/${s}/`))
    if (section) {
      return { kind: 'doc', section, path: rest.replace(/[?#].*$/, ''), anchor }
    }
  }
  return url.protocol === 'https:' || url.protocol === 'http:'
    ? { kind: 'external', url: url.href }
    : null
}
