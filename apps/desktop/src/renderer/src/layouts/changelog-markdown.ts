/** 更新日志的 Markdown 渲染：禁止原始 HTML，只放行 https 链接，不加载外部图片。 */
import markdownIt, { type MarkdownIt, type Token } from 'markdown-it'

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;'
}
const escape = (text: string): string => text.replace(/[&<>"]/g, (c) => ESCAPES[c] ?? c)

const isSafeHttps = (url: string): boolean => {
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

const md: MarkdownIt = markdownIt({ html: false, linkify: true, breaks: true })

md.renderer.rules['image'] = (tokens: Token[], idx: number) => escape(tokens[idx]?.content ?? '')

md.renderer.rules['link_open'] = (tokens: Token[], idx: number) => {
  const href = String(tokens[idx]?.attrGet('href') ?? '')
  if (!isSafeHttps(href)) return '<span class="cl-bad-link">'
  return `<a href="${escape(href)}" rel="noopener noreferrer">`
}

md.renderer.rules['link_close'] = (tokens: Token[], idx: number) => {
  for (let i = idx - 1; i >= 0; i--) {
    if (tokens[i]?.type === 'link_open') {
      const href = String(tokens[i]?.attrGet('href') ?? '')
      return isSafeHttps(href) ? '</a>' : '</span>'
    }
  }
  return '</a>'
}

md.renderer.rules['table_open'] = () => '<div class="cl-table"><table>\n'
md.renderer.rules['table_close'] = () => '</table></div>\n'

export function renderChangelogMarkdown(markdown: string): string {
  return md.render(markdown)
}
