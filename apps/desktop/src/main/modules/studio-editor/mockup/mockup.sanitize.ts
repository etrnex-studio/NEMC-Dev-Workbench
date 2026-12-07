/** HTML 视觉设计稿静态净化器：剥离脚本/危险标签与事件、拦截所有外链并重写 pack:// 资源、注入零权限 CSP。 */
import type { EditorDesignMockupWarning } from '../../../../shared/dto/studio-editor'

export const MOCKUP_CSP =
  "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:;"

export type PackUrlResolver = (rawPackPath: string) => Promise<string | null>

const FORBIDDEN_PAIRED = [
  'script',
  'iframe',
  'object',
  'applet',
  'form',
  'audio',
  'video',
  'foreignObject'
] as const

const FORBIDDEN_VOID = ['embed', 'base', 'meta', 'link', 'source'] as const

const ALLOWED_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=\s]+$/i
const PACK_PREFIX_RE = /^pack:\/\/(.+)$/i
const CSS_ESCAPE_RE = /\\(?:[0-9a-f]{1,6}\s?|[^\n])/i
const MAX_STRIP_PASSES = 6

function addWarning(
  warnings: EditorDesignMockupWarning[],
  code: EditorDesignMockupWarning['code'],
  detail: string
): void {
  if (warnings.length < 40) warnings.push({ code, detail: detail.slice(0, 180) })
}

/** 校验并规范化 pack:// 逻辑路径，拦截路径穿越、盘符、反斜杠与空字节。 */
export function validatePackRelativePath(raw: string): string | null {
  const cleaned = raw.trim().split(/[?#]/)[0] ?? ''
  if (!cleaned || cleaned.includes('\0') || cleaned.includes('\\')) return null
  if (/^[a-zA-Z]:/.test(cleaned) || cleaned.startsWith('/')) return null
  const segments = cleaned.split('/').filter(Boolean)
  if (segments.length === 0) return null
  if (segments.some((seg) => seg === '.' || seg === '..' || seg.includes(':'))) return null
  return segments.join('/')
}

async function replaceAsync(
  source: string,
  pattern: RegExp,
  replacer: (match: RegExpExecArray) => Promise<string>
): Promise<string> {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`
  const re = new RegExp(pattern.source, flags)
  let out = ''
  let lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(source)) !== null) {
    out += source.slice(lastIndex, m.index)
    out += await replacer(m)
    lastIndex = re.lastIndex
  }
  return out + source.slice(lastIndex)
}

async function resolveCssUrlToken(
  rawUrl: string,
  resolvePack: PackUrlResolver,
  warnings: EditorDesignMockupWarning[]
): Promise<string> {
  const trimmed = rawUrl
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim()
  if (!trimmed) return 'none'
  if (CSS_ESCAPE_RE.test(trimmed)) {
    addWarning(warnings, 'blocked_external_url', trimmed)
    return 'none'
  }
  const packMatch = PACK_PREFIX_RE.exec(trimmed)
  const packPath = packMatch?.[1]
  if (packPath) {
    const dataUrl = await resolvePack(packPath)
    return dataUrl ? `url("${dataUrl}")` : 'none'
  }
  if (ALLOWED_DATA_IMAGE_RE.test(trimmed)) return `url("${trimmed}")`
  addWarning(warnings, 'blocked_external_url', trimmed)
  return 'none'
}

function stripCssEscapesAndTags(rawCss: string, warnings: EditorDesignMockupWarning[]): string {
  let css = rawCss.replace(/\/\*[\s\S]*?\*\//g, '')
  css = css.replace(/<\/style[^>]*>?/gi, () => {
    addWarning(warnings, 'sanitized_tag', '</style>')
    return ''
  })
  if (css.includes('<')) {
    addWarning(warnings, 'sanitized_tag', 'css:<')
    css = css.replaceAll('<', '')
  }
  css = css.replace(/@[a-z0-9\\_-]+[^;{}]*[;]?/gi, (m) => {
    if (!CSS_ESCAPE_RE.test(m)) return m
    addWarning(warnings, 'blocked_external_url', 'css-escaped-at-rule')
    return ''
  })
  css = css.replace(/[a-z0-9\\_-]+\s*\([^)]*\)/gi, (m) => {
    const fnName = m.split('(')[0] ?? ''
    if (!CSS_ESCAPE_RE.test(fnName)) return m
    addWarning(warnings, 'sanitized_tag', 'css-escaped-fn')
    return 'none'
  })
  return css
}

async function sanitizeImageSetBlock(
  body: string,
  resolvePack: PackUrlResolver,
  warnings: EditorDesignMockupWarning[]
): Promise<string> {
  let blocked = false
  const cleanedUrls = await replaceAsync(body, /url\(\s*([^)]+?)\s*\)/gi, async (m) => {
    const res = await resolveCssUrlToken(m[1] ?? '', resolvePack, warnings)
    if (res === 'none') blocked = true
    return res
  })
  const cleanedStrings = await replaceAsync(cleanedUrls, /(['"])([^'"]+)\1/g, async (m) => {
    const inner = m[2] ?? ''
    if (inner.startsWith('data:image/')) return m[0]
    const res = await resolveCssUrlToken(inner, resolvePack, warnings)
    if (res === 'none') blocked = true
    return res
  })
  if (blocked) return 'none'
  return `image-set(${cleanedStrings})`
}

export async function sanitizeMockupCss(
  rawCss: string,
  resolvePack: PackUrlResolver,
  warnings: EditorDesignMockupWarning[]
): Promise<string> {
  let css = stripCssEscapesAndTags(rawCss, warnings)
  css = css.replace(/@import\b[^;]*;?/gi, (m) => {
    addWarning(warnings, 'blocked_external_url', m.trim())
    return ''
  })
  css = css.replace(/expression\s*\([^)]*\)/gi, () => {
    addWarning(warnings, 'sanitized_tag', 'css:expression()')
    return 'none'
  })
  css = css.replace(/@font-face\s*\{[^}]*\}/gi, (block) => {
    if (/(?:https?:|\/\/|file:|ftp:)/i.test(block)) {
      addWarning(warnings, 'blocked_external_url', '@font-face external url')
      return ''
    }
    return block
  })
  css = await replaceAsync(css, /(?:-webkit-)?image-set\s*\(([^)]*)\)/gi, async (m) =>
    sanitizeImageSetBlock(m[1] ?? '', resolvePack, warnings)
  )
  return replaceAsync(css, /url\(\s*([^)]+?)\s*\)/gi, async (m) =>
    resolveCssUrlToken(m[1] ?? '', resolvePack, warnings)
  )
}

function stripForbiddenTagsOnce(rawHtml: string, warnings: EditorDesignMockupWarning[]): string {
  let html = rawHtml
  for (const tag of FORBIDDEN_PAIRED) {
    const pairedRe = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi')
    html = html.replace(pairedRe, () => {
      addWarning(warnings, 'sanitized_tag', `<${tag}>`)
      return ''
    })
    const openRe = new RegExp(`<\\/?${tag}\\b[^>]*\\/?>`, 'gi')
    html = html.replace(openRe, () => {
      addWarning(warnings, 'sanitized_tag', `<${tag}>`)
      return ''
    })
  }
  for (const tag of FORBIDDEN_VOID) {
    const voidRe = new RegExp(`<\\/?${tag}\\b[^>]*\\/?>`, 'gi')
    html = html.replace(voidRe, () => {
      addWarning(warnings, 'sanitized_tag', `<${tag}>`)
      return ''
    })
  }
  return html
}

function stripForbiddenTags(rawHtml: string, warnings: EditorDesignMockupWarning[]): string {
  let html = rawHtml
  for (let pass = 0; pass < MAX_STRIP_PASSES; pass++) {
    const next = stripForbiddenTagsOnce(html, warnings)
    if (next === html) break
    html = next
  }
  return html
}

function stripDangerousAttrs(rawHtml: string, warnings: EditorDesignMockupWarning[]): string {
  let html = rawHtml
  html = html.replace(
    /[\s/]+(?:on[a-z]+|srcdoc|formaction)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    (m) => {
      addWarning(warnings, 'sanitized_tag', m.trim().split('=')[0] ?? 'event')
      return ' '
    }
  )
  html = html.replace(/[\s/]+srcset\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, () => {
    addWarning(warnings, 'blocked_external_url', 'srcset')
    return ' '
  })
  return html
}

async function resolveHtmlUrlAttr(
  pair: { readonly attr: string; readonly val: string },
  resolvePack: PackUrlResolver,
  warnings: EditorDesignMockupWarning[]
): Promise<string> {
  const { attr } = pair
  const trimmed = pair.val.trim()
  if (!trimmed) return ` ${attr}=""`
  const lowerAttr = attr.toLowerCase()
  if ((lowerAttr === 'href' || lowerAttr === 'xlink:href') && trimmed.startsWith('#')) {
    return ` ${attr}="${escapeAttr(trimmed)}"`
  }
  const packMatch = PACK_PREFIX_RE.exec(trimmed)
  const packPath = packMatch?.[1]
  if (packPath) {
    const dataUrl = await resolvePack(packPath)
    return dataUrl ? ` ${attr}="${dataUrl}"` : ` ${attr}=""`
  }
  if (ALLOWED_DATA_IMAGE_RE.test(trimmed)) return ` ${attr}="${trimmed}"`
  addWarning(warnings, 'blocked_external_url', trimmed)
  return ` ${attr}=""`
}

export async function sanitizeMockupHtml(
  rawHtml: string,
  resolvePack: PackUrlResolver,
  warnings: EditorDesignMockupWarning[]
): Promise<string> {
  let html = stripForbiddenTags(rawHtml, warnings)
  html = stripDangerousAttrs(html, warnings)
  const styles: string[] = []
  html = await replaceAsync(html, /<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, async (m) => {
    const idx = styles.length
    styles.push(`<style>${await sanitizeMockupCss(m[1] ?? '', resolvePack, warnings)}</style>`)
    return `__NW_SAFE_STYLE_${idx}__`
  })
  // 剥离任何未闭合的 <style> 或游离 </style>，防止吞噬后续 DOM
  html = html.replace(/<\/?style\b[^>]*>?/gi, () => {
    addWarning(warnings, 'sanitized_tag', '<style>')
    return ''
  })
  html = html.replace(/__NW_SAFE_STYLE_(\d+)__/g, (_m, idx) => styles[Number(idx)] ?? '')
  html = await replaceAsync(
    html,
    /[\s/]+style\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    async (m) => {
      const cleaned = await sanitizeMockupCss(m[1] ?? m[2] ?? m[3] ?? '', resolvePack, warnings)
      return ` style="${escapeAttr(cleaned)}"`
    }
  )
  html = await replaceAsync(
    html,
    /[\s/]+(src|href|xlink:href|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    async (m) => {
      const attr = m[1]
      if (!attr) return ''
      return resolveHtmlUrlAttr({ attr, val: m[2] ?? m[3] ?? m[4] ?? '' }, resolvePack, warnings)
    }
  )
  return html
}

export function escapeAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

export function wrapCompiledMockupHtml(input: {
  readonly title: string
  readonly width: number
  readonly height: number
  readonly css: string
  readonly bodyHtml: string
}): string {
  const safeTitle = escapeAttr(input.title)
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="utf-8" />',
    `<meta http-equiv="Content-Security-Policy" content="${MOCKUP_CSP}" />`,
    `<title>${safeTitle}</title>`,
    '<style>',
    '*,*::before,*::after{box-sizing:border-box;}',
    `html,body{margin:0;padding:0;width:${input.width}px;height:${input.height}px;overflow:hidden;background:#14171c;color:#e6eaf2;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;}`,
    '.nw-mc-ctrl{display:inline-block;image-rendering:pixelated;vertical-align:top;object-fit:contain;}',
    '.nw-mc-ctrl--fill{object-fit:fill;}',
    '.nw-mc-ctrl--cover{object-fit:cover;}',
    '.nw-mc-ctrl-wrap{position:relative;display:inline-block;vertical-align:top;overflow:hidden;}',
    '.nw-mc-ctrl-wrap>img{display:block;width:100%;height:100%;image-rendering:pixelated;object-fit:contain;}',
    '.nw-mc-ctrl-wrap--fill>img{object-fit:fill;}',
    '.nw-mc-ctrl-wrap--cover>img{object-fit:cover;}',
    '.nw-mc-ctrl-lbl{position:absolute;white-space:nowrap;pointer-events:none;line-height:1.1;}',
    '.nw-mc-ctrl-missing{display:inline-flex;align-items:center;justify-content:center;padding:2px 4px;border:1px dashed #d99b38;background:rgba(217,155,56,0.12);color:#f0c36d;font:11px/1.2 monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    input.css,
    '</style>',
    '</head>',
    `<body>${input.bodyHtml}</body>`,
    '</html>'
  ].join('\n')
}
