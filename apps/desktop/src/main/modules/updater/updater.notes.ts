/** 把 GitHub 发布页的发布说明（HTML 或 Markdown）整理为干净的 Markdown，不把原始 HTML 交给界面。 */
import TurndownService from 'turndown'

const NOTES_LIMIT = 12_000
const HTML_TAG = /<\/?[a-z][\w-]*[\s>/]/i

interface ElementLike {
  readonly nodeName: string
  readonly textContent: string | null
  getAttribute(name: string): string | null
}

const el = (node: unknown) => node as ElementLike

function createConverter(): TurndownService {
  const service = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*'
  })
  service.remove(['script', 'style', 'svg', 'noscript', 'iframe'])
  service.addRule('img', {
    filter: 'img',
    replacement: (_content, node) => el(node).getAttribute('alt')?.trim() ?? ''
  })
  service.addRule('codeBlock', {
    filter: (node) => node.nodeName === 'PRE',
    replacement: (_content, node) => {
      const text = (node.textContent ?? '').replace(/\n$/, '')
      const fence = text.includes('```') ? '~~~' : '```'
      return `\n\n${fence}\n${text}\n${fence}\n\n`
    }
  })
  return service
}

/** HTML 转为 Markdown，本身已是 Markdown 时保持原格式；过长时截断。 */
export function formatReleaseNotes(raw: string | null | undefined): string | undefined {
  if (!raw?.trim()) return undefined
  const converted = HTML_TAG.test(raw) ? createConverter().turndown(raw) : raw
  const normalized = converted
    .replace(/\r\n?/g, '\n')
    .replace(/^([ \t]*)- +/gm, '$1- ')
    .replace(/^[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!normalized) return undefined
  return normalized.length > NOTES_LIMIT ? `${normalized.slice(0, NOTES_LIMIT)}…` : normalized
}
