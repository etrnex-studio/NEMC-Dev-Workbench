/** 从源码中提取注释与字符串字面量，供注释体检使用。 */
import ts from 'typescript'

export interface CommentText {
  line: number
  block: boolean
  header: boolean
  body: string[]
}

export interface StringText {
  line: number
  text: string
}

export interface SourceText {
  comments: CommentText[]
  strings: StringText[]
}

const lineOf = (text: string, pos: number): number => text.slice(0, pos).split('\n').length

function bodyLines(raw: string): string[] {
  if (raw.startsWith('//')) return [raw.slice(2).trim()]
  return raw
    .replace(/^\/\*\*?|\*\/$/g, '')
    .split('\n')
    .map((l) => l.replace(/^\s*\*\s?/, '').trim())
    .filter(Boolean)
}

const isStringNode = (node: ts.Node): node is ts.LiteralLikeNode =>
  ts.isStringLiteral(node) ||
  ts.isNoSubstitutionTemplateLiteral(node) ||
  ts.isTemplateHead(node) ||
  ts.isTemplateMiddle(node) ||
  ts.isTemplateTail(node)

function walk(sf: ts.SourceFile, ranges: Map<number, ts.CommentRange>, strings: ts.Node[]): void {
  const text = sf.text
  const visit = (node: ts.Node): void => {
    for (const r of ts.getLeadingCommentRanges(text, node.getFullStart()) ?? [])
      ranges.set(r.pos, r)
    for (const r of ts.getTrailingCommentRanges(text, node.getEnd()) ?? []) ranges.set(r.pos, r)
    if (isStringNode(node)) strings.push(node)
    node.getChildren(sf).forEach(visit)
  }
  visit(sf)
}

function scriptText(text: string, fileName: string, offsetLine: number): SourceText {
  const kind = /\.(js|cjs|mjs)$/.test(fileName) ? ts.ScriptKind.JS : ts.ScriptKind.TS
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind)
  const firstCode = sf.statements[0]?.getStart(sf) ?? text.length
  const ranges = new Map<number, ts.CommentRange>()
  const nodes: ts.Node[] = []
  walk(sf, ranges, nodes)
  const comments = [...ranges.values()]
    .sort((a, b) => a.pos - b.pos)
    .map((r, i) => ({
      line: lineOf(text, r.pos) + offsetLine,
      block: r.kind === ts.SyntaxKind.MultiLineCommentTrivia,
      // 只有文件中的第一段注释算文件头；紧贴第一条语句的说明属于该语句
      header: i === 0 && r.pos < firstCode && offsetLine === 0,
      body: bodyLines(text.slice(r.pos, r.end))
    }))
  const strings = nodes.map((n) => ({
    line: lineOf(text, n.getStart(sf)) + offsetLine,
    text: (n as ts.LiteralLikeNode).text
  }))
  return { comments, strings }
}

function patternComments(text: string, pattern: RegExp, offsetLine = 0): CommentText[] {
  return [...text.matchAll(pattern)].map((m) => ({
    line: lineOf(text, m.index) + offsetLine,
    block: true,
    header: false,
    body: bodyLines(`/*${m[1] ?? ''}*/`)
  }))
}

function vueText(text: string, file: string): SourceText {
  const out: SourceText = { comments: patternComments(text, /<!--([\s\S]*?)-->/g), strings: [] }
  for (const m of text.matchAll(/(<script[^>]*>)([\s\S]*?)<\/script>/g)) {
    const offset = lineOf(text, m.index + (m[1]?.length ?? 0)) - 1
    const part = scriptText(m[2] ?? '', `${file}.ts`, offset)
    out.comments.push(...part.comments)
    out.strings.push(...part.strings)
  }
  for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
    out.comments.push(
      ...patternComments(m[1] ?? '', /\/\*([\s\S]*?)\*\//g, lineOf(text, m.index) - 1)
    )
  }
  return out
}

export function collectText(file: string, text: string): SourceText {
  if (file.endsWith('.css'))
    return { comments: patternComments(text, /\/\*([\s\S]*?)\*\//g), strings: [] }
  if (file.endsWith('.vue')) return vueText(text, file)
  return scriptText(text, file, 0)
}
