/** Agent 消息 Markdown 安全渲染与 ACP 跳转链接解析：禁用原始 HTML，支持 file:/// 路径、UI 节点路径与外链安全解析。 */
import markdownIt, { type MarkdownIt, type Token } from 'markdown-it'
import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import python from 'highlight.js/lib/languages/python'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'

hljs.registerLanguage('json', json)
hljs.registerLanguage('python', python)
hljs.registerLanguage('javascript', javascript)
hljs.registerLanguage('typescript', typescript)
hljs.registerLanguage('bash', bash)
hljs.registerLanguage('xml', xml)
hljs.registerLanguage('yaml', yaml)
hljs.registerAliases(['py'], { languageName: 'python' })
hljs.registerAliases(['js'], { languageName: 'javascript' })
hljs.registerAliases(['ts'], { languageName: 'typescript' })
hljs.registerAliases(['sh', 'shell', 'powershell', 'ps1'], { languageName: 'bash' })

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c)

const NODE_PATH_RE = /^\/[A-Za-z0-9_.\-@]+(?:\/[A-Za-z0-9_.\-@]+)*$/
const FILE_EXT_RE = /\.(?:json|jsonc|py|png|jpg|jpeg|tga|lang|mcfunction|md|txt|ts|js|vue)$/i

export interface ParsedFileRef {
  readonly path: string
  readonly line?: number
}

function stripLineSuffix(raw: string): { readonly pathText: string; readonly line?: number } {
  let text = raw.trim()
  let line: number | undefined
  const hashIdx = text.indexOf('#')
  if (hashIdx >= 0) {
    const m = /^L(\d+)(?:-L?\d+)?$/i.exec(text.slice(hashIdx + 1))
    if (m) line = Number(m[1])
    text = text.slice(0, hashIdx)
  }
  const colonLine = /:(\d+)(?::\d+)?$/.exec(text)
  if (colonLine && !/^[A-Za-z]:\d+$/.test(text)) {
    line ??= Number(colonLine[1])
    text = text.slice(0, colonLine.index)
  }
  return { pathText: text, ...(line !== undefined ? { line } : {}) }
}

/** 解析 file:/// URI 或 Windows/POSIX 路径（兼容 %20 空格、#L12-L20 与 /D:/... 前导斜杠）。 */
export function parseFileReference(raw: string): ParsedFileRef | null {
  if (!raw.trim()) return null
  const stripped = stripLineSuffix(raw)
  let text = stripped.pathText
  if (/^file:\/\//i.test(text)) {
    text = text.replace(/^file:\/\//i, '')
    try {
      text = decodeURIComponent(text)
    } catch {
      // 保留原始文本
    }
  }
  text = text.replace(/^\/+([A-Za-z]:[\\/])/, '$1')
  if (!text || (!/^[A-Za-z]:[\\/]/.test(text) && !text.startsWith('/'))) return null
  return {
    path: text.replaceAll('\\', '/'),
    ...(stripped.line !== undefined ? { line: stripped.line } : {})
  }
}

/** 归一化工具标题中携带的绝对路径（如 `File /D:/...`）。 */
export function extractFileRefFromToolTitle(title: string): ParsedFileRef | null {
  const m = /^(?:File|Read|Edit|Write|Open)\s+(.+)$/i.exec(title.trim())
  const matched = m?.[1]
  if (!matched) return null
  return parseFileReference(matched)
}

export function isNodePathLiteral(text: string): boolean {
  const trimmed = text.trim()
  if (!NODE_PATH_RE.test(trimmed)) return false
  if (/^\/[A-Za-z]:\//.test(trimmed)) return false
  if (FILE_EXT_RE.test(trimmed)) return false
  return true
}

function isSafeHttpsUrl(href: string): boolean {
  try {
    return new URL(href).protocol === 'https:'
  } catch {
    return false
  }
}

const md: MarkdownIt = markdownIt({
  html: false,
  breaks: true,
  linkify: false
})

function resolveCopyLabel(env: unknown): string {
  const raw = (env as { readonly copyLabel?: unknown } | null)?.copyLabel
  return typeof raw === 'string' && raw ? escapeHtml(raw) : 'Copy'
}

function renderCodeFence(token: Token | undefined, env: unknown): string {
  const code = token?.content ?? ''
  const rawLang = (token?.info ?? '').trim().split(/\s+/)[0] ?? ''
  const cleanLang = rawLang.toLowerCase()
  const language = cleanLang && hljs.getLanguage(cleanLang) ? cleanLang : null
  const body = language
    ? hljs.highlight(code, { language, ignoreIllegals: true }).value
    : escapeHtml(code)
  const label = escapeHtml(language ?? (cleanLang || 'text'))
  return (
    `<div class="amd-code">` +
    `<div class="amd-code__head"><span>${label}</span>` +
    `<button type="button" class="amd-code__copy" data-copy-code="1">${resolveCopyLabel(env)}</button></div>` +
    `<pre class="amd-code__pre"><code class="hljs">${body}</code></pre></div>`
  )
}

md.renderer.rules['fence'] = (...args) => renderCodeFence(args[0][args[1]], args[3])

// markdown-it 默认 validateLink 会拦截 file:// 协议；此处仅放行 file:// 与 https://（与主进程 openExternalSafely 一致）
md.validateLink = (url: string): boolean => {
  const trimmed = url.trim()
  return /^file:\/\//i.test(trimmed) || isSafeHttpsUrl(trimmed)
}

md.renderer.rules['link_open'] = (tokens: Token[], idx: number) => {
  const href = String(tokens[idx]?.attrGet('href') ?? '').trim()
  const fileRef = /^file:\/\//i.test(href) ? parseFileReference(href) : null
  if (fileRef) {
    const lineAttr = fileRef.line !== undefined ? ` data-file-line="${fileRef.line}"` : ''
    return `<a href="#" class="amd-link amd-link--file" data-file-path="${escapeHtml(fileRef.path)}"${lineAttr} aria-label="${escapeHtml(fileRef.path)}">`
  }
  if (isSafeHttpsUrl(href)) {
    return `<a href="#" class="amd-link amd-link--ext" data-ext-url="${escapeHtml(href)}" aria-label="${escapeHtml(href)}">`
  }
  // 拦截 javascript: / data: / 非 https 协议
  return '<span class="amd-link-blocked">'
}

md.renderer.rules['link_close'] = (tokens: Token[], idx: number) => {
  for (let i = idx - 1; i >= 0; i--) {
    if (tokens[i]?.type === 'link_open') {
      const href = String(tokens[i]?.attrGet('href') ?? '').trim()
      const ok = (/^file:\/\//i.test(href) && parseFileReference(href)) || isSafeHttpsUrl(href)
      return ok ? '</a>' : '</span>'
    }
  }
  return '</a>'
}

md.renderer.rules['code_inline'] = (tokens: Token[], idx: number) => {
  const raw = tokens[idx]?.content ?? ''
  if (isNodePathLiteral(raw)) {
    const p = raw.trim()
    return `<button type="button" class="amd-chip amd-chip--node" data-node-path="${escapeHtml(p)}" aria-label="${escapeHtml(p)}">${escapeHtml(p)}</button>`
  }
  const fileRef = FILE_EXT_RE.test(raw) ? parseFileReference(raw) : null
  if (fileRef) {
    const lineAttr = fileRef.line !== undefined ? ` data-file-line="${fileRef.line}"` : ''
    return `<button type="button" class="amd-chip amd-chip--file" data-file-path="${escapeHtml(fileRef.path)}"${lineAttr} aria-label="${escapeHtml(fileRef.path)}">${escapeHtml(raw.trim())}</button>`
  }
  return `<code class="amd-inline-code">${escapeHtml(raw)}</code>`
}

md.renderer.rules['image'] = (tokens: Token[], idx: number) => {
  const alt = tokens[idx]?.content ?? ''
  return alt ? `<span class="amd-img-alt">[${escapeHtml(alt)}]</span>` : ''
}

md.renderer.rules['table_open'] = () => '<div class="amd-table-wrap"><table>\n'
md.renderer.rules['table_close'] = () => '</table></div>\n'

export function renderAgentMarkdown(
  source: string,
  opts?: { readonly copyLabel?: string }
): string {
  if (!source) return ''
  return md.render(source, { copyLabel: opts?.copyLabel ?? 'Copy' })
}
