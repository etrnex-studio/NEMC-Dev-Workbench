/**
 * 正文转换：只截取 VuePress 的正文容器，转成 Markdown 交给界面（界面不接收站点的 HTML）。
 * 去掉标题锚点、脚本与外链图标；代码块标注语言；表格按 GFM 写法；图片与链接改成绝对地址。
 */
import TurndownService from 'turndown'

const CONTENT_OPENS = [
  /<div class="theme-default-content[^"]*">/,
  /<div\b[^>]*\bclass="[^"]*\bvp-doc\b[^"]*"[^>]*>/
] as const
const DIV_TOKEN = /<div\b|<\/div>/g

/** 截取正文容器（同时兼容旧版 VuePress 与新版 VitePress，按 div 的嵌套配对找到结尾）。 */
function extractContent(html: string): string | null {
  for (const pattern of CONTENT_OPENS) {
    const open = pattern.exec(html)
    if (!open) continue
    const start = open.index + open[0].length
    let depth = 1
    DIV_TOKEN.lastIndex = start
    for (let m = DIV_TOKEN.exec(html); m; m = DIV_TOKEN.exec(html)) {
      depth += m[0] === '</div>' ? -1 : 1
      if (depth === 0) return html.slice(start, m.index)
    }
  }
  return null
}

const absolute = (url: string, base: string): string => {
  try {
    return new URL(url, base).href
  } catch {
    return ''
  }
}

const cellText = (markdown: string): string =>
  markdown.replace(/\n+/g, ' ').replace(/\|/g, '\\|').trim()

/** 主进程没有 DOM 类型，按用到的属性声明（节点来自 Turndown 内置的解析器）。 */
interface ElementLike {
  readonly nodeName: string
  readonly className: string
  readonly textContent: string | null
  readonly innerHTML: string
  readonly parentNode: ElementLike | null
  getAttribute(name: string): string | null
}

interface RowLike {
  readonly cells: ArrayLike<ElementLike>
}

const el = (node: unknown) => node as ElementLike

function tableToMarkdown(service: TurndownService, table: unknown): string {
  const rows = Array.from((table as { rows?: ArrayLike<RowLike> }).rows ?? [])
  if (!rows.length) return ''
  const line = (row: RowLike) =>
    `| ${Array.from(row.cells)
      .map((cell) => cellText(service.turndown(cell.innerHTML)))
      .join(' | ')} |`
  const [head, ...body] = rows
  const width = head?.cells.length ?? 0
  const divider = `| ${Array.from({ length: width }, () => '---').join(' | ')} |`
  return `\n\n${[head ? line(head) : '', divider, ...body.map(line)].join('\n')}\n\n`
}

/** 代码块的语言写在外层 div 或 pre 的 class（language-python）上。 */
function codeLanguage(node: ElementLike): string {
  const own = /language-([\w-]+)/.exec(node.className)?.[1]
  const outer = /language-([\w-]+)/.exec(node.parentNode?.className ?? '')
  return own ?? outer?.[1] ?? ''
}

let currentBase = ''

function addVitePressRules(service: TurndownService): void {
  service.addRule('vpCopyButton', {
    filter: (node) =>
      (node.nodeName === 'BUTTON' && /\bcopy\b/.test(node.className)) ||
      (node.nodeName === 'SPAN' && /\blang\b/.test(node.className)) ||
      (node.nodeName === 'DIV' && /\bline-numbers-wrapper\b/.test(node.className)),
    replacement: () => ''
  })
  service.addRule('vpCustomBlock', {
    filter: (node) => node.nodeName === 'DIV' && /\bcustom-block\b/.test(node.className),
    replacement: (content) =>
      `\n\n${content
        .trim()
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n')}\n\n`
  })
}

function createMarkdownConverter(): TurndownService {
  const service = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*'
  })
  service.remove(['script', 'style', 'svg', 'noscript'])
  addVitePressRules(service)
  service.addRule('code', {
    filter: (node) => node.nodeName === 'PRE',
    replacement: (_content, node) => {
      const text = (node.textContent ?? '').replace(/\n$/, '')
      const fence = text.includes('```') ? '~~~' : '```'
      return `\n\n${fence}${codeLanguage(el(node))}\n${text}\n${fence}\n\n`
    }
  })
  service.addRule('table', {
    filter: 'table',
    replacement: (_content, node) => tableToMarkdown(service, node)
  })
  // “服务端”“客户端”等彩色标签：转成行内代码，界面再按文字着色
  service.addRule('label', {
    filter: (node) =>
      node.nodeName === 'SPAN' &&
      /color\s*:/.test(node.getAttribute('style') ?? '') &&
      (node.textContent ?? '').trim().length <= 8,
    // 相邻的标签之间留空格，否则两个反引号会连成一个
    replacement: (content) => (content.trim() ? `\`${content.trim()}\` ` : '')
  })
  service.addRule('image', {
    filter: 'img',
    replacement: (_content, node) => {
      const src = absolute(el(node).getAttribute('src') ?? '', currentBase)
      const alt = (el(node).getAttribute('alt') ?? '').replace(/[[\]]/g, '')
      return src ? `![${alt}](${src})` : ''
    }
  })
  service.addRule('link', {
    filter: (node) => node.nodeName === 'A' && Boolean(node.getAttribute('href')),
    replacement: (content, node) => {
      const href = absolute(el(node).getAttribute('href') ?? '', currentBase)
      const text = content.trim()
      return href && text ? `[${text}](${href.replace(/\)/g, '%29')})` : text
    }
  })
  // 后加的规则优先：标题锚点与读屏文字要先于一般链接处理
  service.addRule('anchor', {
    filter: (node) => node.nodeName === 'A' && /header-anchor/.test(node.className),
    replacement: () => ''
  })
  service.addRule('screenReader', {
    filter: (node) => node.nodeName === 'SPAN' && /sr-only/.test(node.className),
    replacement: () => ''
  })
  return service
}

const converter = createMarkdownConverter()

/** 页面 HTML → 正文 Markdown；没有正文容器时返回 null。 */
export function pageToMarkdown(html: string, url: string): string | null {
  const content = extractContent(html)
  if (content === null) return null
  currentBase = url
  try {
    // 去掉锚点与 VitePress 零宽空格后标题前会多出空格；列表里的块之间会留下只有空格的行
    return converter
      .turndown(content)
      .replace(/\u200b/g, '')
      .replace(/^(#{1,6}) +/gm, '$1 ')
      .replace(/^[ \t]+$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  } finally {
    currentBase = ''
  }
}
