/**
 * 文档正文渲染：markdown-it（html: false，不渲染任何原始 HTML）加 highlight.js 着色。
 * 标题按 VuePress 的写法生成锚点，站内的 #锚点 链接才能对上；图片只显示官网文档站下的地址。
 */
import markdownIt, { type MarkdownIt, type Token } from 'markdown-it'
import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import ini from 'highlight.js/lib/languages/ini'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import lua from 'highlight.js/lib/languages/lua'
import python from 'highlight.js/lib/languages/python'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'
import { slugify } from './slugify'

hljs.registerLanguage('python', python)
hljs.registerLanguage('json', json)
hljs.registerLanguage('javascript', javascript)
hljs.registerLanguage('bash', bash)
hljs.registerLanguage('xml', xml)
hljs.registerLanguage('lua', lua)
hljs.registerLanguage('ini', ini)
hljs.registerLanguage('yaml', yaml)
hljs.registerAliases(['py'], { languageName: 'python' })
hljs.registerAliases(['js'], { languageName: 'javascript' })
hljs.registerAliases(['sh', 'shell'], { languageName: 'bash' })

const DOCS_IMAGE_PREFIX = 'https://mc.163.com/'

/** 官网把“服务端”“客户端”标成彩色文字，转换后是行内代码，这里还原成标签。 */
const LABELS: Readonly<Record<string, string>> = { 服务端: 'is-server', 客户端: 'is-client' }

export interface DocHeading {
  readonly level: number
  readonly title: string
  readonly id: string
}

export interface RenderedDoc {
  readonly html: string
  readonly headings: readonly DocHeading[]
}

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;'
}
const escape = (text: string): string => text.replace(/[&<>"]/g, (c) => ESCAPES[c] ?? c)

const md: MarkdownIt = markdownIt({
  html: false,
  linkify: false,
  highlight(code: string, lang: string): string {
    const language = lang && hljs.getLanguage(lang) ? lang : null
    if (!language) return ''
    const { value } = hljs.highlight(code, { language, ignoreIllegals: true })
    return `<pre class="doc-code"><code class="hljs language-${escape(language)}">${value}</code></pre>`
  }
})

md.renderer.rules['code_inline'] = (tokens: Token[], idx: number) => {
  const content = tokens[idx]?.content ?? ''
  const label = LABELS[content]
  return label
    ? `<span class="doc-label ${label}">${escape(content)}</span>`
    : `<code>${escape(content)}</code>`
}

md.renderer.rules['image'] = (tokens: Token[], idx: number) => {
  const token = tokens[idx]
  const src = String(token?.attrGet('src') ?? '')
  const alt = token?.content ?? ''
  if (!src.startsWith(DOCS_IMAGE_PREFIX)) return escape(alt)
  return `<img src="${escape(src)}" alt="${escape(alt)}" loading="lazy">`
}

md.renderer.rules['table_open'] = () => '<div class="doc-table"><table>\n'
md.renderer.rules['table_close'] = () => '</table></div>\n'

/** 给标题加锚点（重名时加序号），并收集二、三级标题作为本页小节。 */
function annotateHeadings(tokens: Token[]): DocHeading[] {
  const used = new Map<string, number>()
  const headings: DocHeading[] = []
  tokens.forEach((token, i) => {
    if (token.type !== 'heading_open') return
    const title = tokens[i + 1]?.children?.map((c) => c.content).join('') ?? ''
    const base = slugify(title) || 'section'
    const seen = used.get(base) ?? 0
    used.set(base, seen + 1)
    const id = seen ? `${base}-${seen}` : base
    token.attrSet('id', id)
    const level = Number(token.tag.slice(1))
    if (level === 2 || level === 3) headings.push({ level, title, id })
  })
  return headings
}

export function renderDoc(markdown: string): RenderedDoc {
  const env = {}
  const tokens = md.parse(markdown, env)
  const headings = annotateHeadings(tokens)
  return { html: md.renderer.render(tokens, md.options, env), headings }
}
