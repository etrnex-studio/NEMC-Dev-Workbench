/**
 * json 阶段（错误码 40）：编码、能否解析（与游戏一样允许注释与尾随逗号）、xx:数字 形式的键；
 * 机审对解码失败的文件同时报编码与无效两条；严格解析不接受的注释、尾随逗号与 BOM 另报警告。
 */
import { commentEnd, stringEnd } from '../../manifest/jsonc'
import { finding, type ReviewFinding } from '../finding'
import { baseName } from '../layout'
import { decodeUtf8, extOf, MAX_TEXT, type StageContext } from './context'

/** from 之后第一个不是空白、也不在注释里的字符。 */
function nextSignificant(text: string, from: number): string | undefined {
  let i = from
  while (i < text.length) {
    const ch = text[i] ?? ''
    const end = ch === '/' ? commentEnd(text, i) : i
    if (end < 0) return undefined
    if (end > i) i = end
    else if (/\s/.test(ch)) i += 1
    else return ch
  }
  return undefined
}

/** 把注释与尾随逗号换成空格（保留换行），位置与原文一一对应。 */
function blankExtras(text: string): string {
  const chars = text.split('')
  const blank = (from: number, to: number): void => {
    for (let k = from; k < to; k++) if (chars[k] !== '\n') chars[k] = ' '
  }
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === '"') {
      i = stringEnd(text, i)
      continue
    }
    const end = ch === '/' ? commentEnd(text, i) : i
    if (end < 0) break
    if (end > i) blank(i, end)
    const next = ch === ',' ? nextSignificant(text, i + 1) : undefined
    if (next === '}' || next === ']') blank(i, i + 1)
    i = end > i ? end : i + 1
  }
  return chars.join('')
}

interface JsonProblem {
  readonly message: string
  readonly line: number | null
  readonly column: number | null
}

function positionOf(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, offset)
  const line = before.split('\n').length
  return { line, column: offset - (before.lastIndexOf('\n') + 1) }
}

/** 解析失败时的原因与位置；能解析时为 null。 */
function jsonProblem(text: string): JsonProblem | null {
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  try {
    JSON.parse(blankExtras(body))
    return null
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const at = /position (\d+)/.exec(message)
    if (!at) return { message, line: null, column: null }
    return { message, ...positionOf(body, Number(at[1])) }
  }
}

const NUMERIC_KEY = /^[^:\s]+:\d+$/

/** 全部键（深度优先）。 */
function keysOf(value: unknown, out: Set<string>): Set<string> {
  if (Array.isArray(value)) for (const item of value) keysOf(item, out)
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      out.add(key)
      keysOf(item, out)
    }
  }
  return out
}

function numericKeys(text: string, file: string): ReviewFinding[] {
  let value: unknown
  try {
    value = JSON.parse(blankExtras(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text))
  } catch {
    // 解析失败已由 jsonProblem 报告
    return []
  }
  return [...keysOf(value, new Set())]
    .filter((key) => NUMERIC_KEY.test(key))
    .map((key) => {
      const at = text.indexOf(JSON.stringify(key))
      const line = at < 0 ? null : positionOf(text, at).line
      return finding('json-numeric-key', { file, line, params: { key } })
    })
}

/** 字符串之外第一处注释的位置；没有时为 -1。 */
function commentAt(text: string): number {
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === '"') {
      i = stringEnd(text, i)
      continue
    }
    const end = ch === '/' ? commentEnd(text, i) : i
    if (end > i) return i
    if (end < 0) return -1
    i += 1
  }
  return -1
}

interface Nonstandard {
  readonly problem: 'bom' | 'comment' | 'trailing-comma'
  readonly line: number | null
}

const hasBom = (bytes: Uint8Array): boolean =>
  bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf

/** 游戏能读、严格的 JSON 解析不接受的写法；已能按宽松规则解析的文本才检查（解码时已去掉 BOM）。 */
function nonstandardOf(text: string, bom: boolean): Nonstandard | null {
  if (bom) return { problem: 'bom', line: 1 }
  try {
    JSON.parse(text)
    return null
  } catch {
    const at = commentAt(text)
    return at < 0
      ? { problem: 'trailing-comma', line: null }
      : { problem: 'comment', line: positionOf(text, at).line }
  }
}

async function jsonFile(ctx: StageContext, path: string): Promise<ReviewFinding[]> {
  const bytes = await ctx.index.tree.read(path, MAX_TEXT)
  if (!bytes || bytes.length >= MAX_TEXT) return []
  // manifest 的编码与注释由 manifest 阶段报告（错误码 38）
  const manifest = baseName(path) === 'manifest.json'
  const text = decodeUtf8(bytes)
  if (text === null) {
    if (manifest) return []
    return [
      finding('json-encoding', { file: path }),
      finding('json-parse', { file: path, params: { message: '' } })
    ]
  }
  const problem = jsonProblem(text)
  if (problem) {
    const { message, line, column } = problem
    return [finding('json-parse', { file: path, line, column, params: { message } })]
  }
  const extra = manifest ? null : nonstandardOf(text, hasBom(bytes))
  const nonstandard = extra
    ? [
        finding('json-nonstandard', {
          file: path,
          line: extra.line,
          params: { problem: extra.problem }
        })
      ]
    : []
  return [...nonstandard, ...numericKeys(text, path)]
}

export async function jsonStage(ctx: StageContext): Promise<ReviewFinding[]> {
  const out: ReviewFinding[] = []
  for (const entry of ctx.index.tree.entries) {
    if (!entry.dir && extOf(entry.path) === 'json') out.push(...(await jsonFile(ctx, entry.path)))
  }
  return out
}
