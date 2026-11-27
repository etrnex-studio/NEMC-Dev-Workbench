/** 日志行的语法着色：时间戳、级别与来源标签、其他方括号标签、数字、字符串与对象表示；查找命中叠加在上面。 */

type TokenKind =
  | 'stamp'
  | 'lv-info'
  | 'lv-warn'
  | 'lv-debug'
  | 'lv-error'
  | 'tag'
  | 'number'
  | 'string'
  | 'repr'
  | 'link'
  | 'text'

/** Traceback 里指向源码的位置。 */
export interface SourceRef {
  readonly file: string
  readonly line: number
}

export interface Token {
  readonly text: string
  readonly kind: TokenKind
  /** link 才有：点击后打开这个位置。 */
  readonly ref?: SourceRef
}

export interface Segment extends Token {
  readonly hit: boolean
}

/** 行首的来源（调试模组给 Python 输出加的前缀、MCDK 自己的输出）与随后的时间：[年-月-日 时:分:秒,毫秒]。 */
const HEAD = /^(\[(?:Python|MCDK)\]\s?)?(\[\d{4}-\d{2}-\d{2}[ T][\d:.,]+\]\s?)?/
const TOKEN =
  /(?<link>File "[^"\n]{1,400}", line \d+)|(?<tag>\[[\w.-]{1,40}\])|(?<str>'[^'\n]{0,200}'|"[^"\n]{0,200}")|(?<repr><[^<>\n]{1,200}>)|(?<num>\b0x[0-9a-fA-F]+\b|-?\b\d+(?:\.\d+)?\b)/g

/** Traceback 的位置：File "<路径>", line <行号>。LINK 用来查找，LINK_PARTS 用来取出路径与行号。 */
const LINK = /File "[^"\n]{1,400}", line \d+/g
const LINK_PARTS = /^File "([^"\n]{1,400})", line (\d+)$/

function linkToken(text: string): Token {
  const m = LINK_PARTS.exec(text)
  return m
    ? { text, kind: 'link', ref: { file: m[1] ?? '', line: Number(m[2]) } }
    : { text, kind: 'text' }
}

/** 把文字里的 Traceback 位置分出来，其余保持 kind。 */
function withLinks(text: string, kind: TokenKind): Token[] {
  const out: Token[] = []
  let at = 0
  for (const m of text.matchAll(LINK)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index), kind })
    out.push(linkToken(m[0]))
    at = m.index + m[0].length
  }
  if (at < text.length) out.push({ text: text.slice(at), kind })
  return out
}

const LEVELS: Readonly<Record<string, TokenKind>> = {
  INFO: 'lv-info',
  DEBUG: 'lv-debug',
  WARN: 'lv-warn',
  WARNING: 'lv-warn',
  ERROR: 'lv-error',
  FATAL: 'lv-error',
  CRITICAL: 'lv-error'
}

const isLevel = (kind: TokenKind | undefined): boolean => kind?.startsWith('lv-') === true

/** 方括号标签：级别本身按级别着色，紧跟在级别后面的来源标签（如 [Developer]）沿用同一颜色。 */
function tagKind(tag: string, previous: Token | undefined, gap: boolean): TokenKind {
  const level = LEVELS[tag.slice(1, -1).toUpperCase()]
  if (level) return level
  return !gap && isLevel(previous?.kind) ? (previous?.kind ?? 'tag') : 'tag'
}

/** 行首的来源与时间戳；都没有时为空。 */
function headOf(text: string): Token[] {
  const [, source = '', stamp = ''] = HEAD.exec(text) ?? []
  return [
    ...(source ? [{ text: source, kind: 'tag' as const }] : []),
    ...(stamp ? [{ text: stamp, kind: 'stamp' as const }] : [])
  ]
}

const lengthOf = (tokens: readonly Token[]): number => tokens.reduce((n, t) => n + t.text.length, 0)

/** 只分出来源、时间戳与 Traceback 位置，其余原样（关闭着色与错误行用）。 */
export function plainTokens(text: string): Token[] {
  const head = headOf(text)
  const rest = text.slice(lengthOf(head))
  return rest ? [...head, ...withLinks(rest, 'text')] : head
}

/** 一处匹配的 kind：Traceback 位置、方括号标签、字符串、对象表示或数字。 */
function kindOf(m: RegExpExecArray, previous: Token | undefined, gap: boolean): TokenKind {
  const g = m.groups ?? {}
  if (g['link']) return 'link'
  if (g['tag']) return tagKind(m[0], previous, gap)
  if (g['str']) return 'string'
  return g['repr'] ? 'repr' : 'number'
}

export function tokenize(text: string): Token[] {
  const out: Token[] = headOf(text)
  let at = lengthOf(out)
  TOKEN.lastIndex = at
  for (let m = TOKEN.exec(text); m; m = TOKEN.exec(text)) {
    const gap = m.index > at
    if (gap) out.push({ text: text.slice(at, m.index), kind: 'text' })
    const kind = kindOf(m, out.at(-1), gap)
    out.push(kind === 'link' ? linkToken(m[0]) : { text: m[0], kind })
    at = m.index + m[0].length
  }
  if (at < text.length) out.push({ text: text.slice(at), kind: 'text' })
  return out
}

/** 按查找命中的区间切开各段，命中的部分标记出来；区间按整行的位置给出。 */
export function withHits(tokens: readonly Token[], ranges: readonly [number, number][]): Segment[] {
  const out: Segment[] = []
  let pos = 0
  for (const token of tokens) {
    const end = pos + token.text.length
    let cut = pos
    for (const [a, b] of ranges) {
      if (b <= pos || a >= end) continue
      const [s, e] = [Math.max(a, pos), Math.min(b, end)]
      if (s > cut) out.push({ ...token, text: token.text.slice(cut - pos, s - pos), hit: false })
      out.push({ ...token, text: token.text.slice(s - pos, e - pos), hit: true })
      cut = e
    }
    if (cut < end) out.push({ ...token, text: token.text.slice(cut - pos), hit: false })
    pos = end
  }
  return out
}
