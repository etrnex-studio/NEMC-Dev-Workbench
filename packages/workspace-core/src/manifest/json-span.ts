/** 在宽松 JSON 文本中定位值的区间，只改写需要改的部分，注释、键序与其余缩进保持不变。 */
import { asObject } from './json-read'
import { commentEnd, stringEnd } from './jsonc'

export interface ValueSpan {
  readonly start: number
  readonly end: number
  /** 键所在行的缩进。 */
  readonly indent: string
}

const SPACE = /\s/

/** 跳过空白与注释，返回下一个有意义字符的下标。 */
export function skip(text: string, from: number): number {
  let i = from
  while (i < text.length) {
    if (SPACE.test(text[i] ?? '')) i += 1
    else if (text[i] === '/' && commentEnd(text, i) > i) i = commentEnd(text, i)
    else break
  }
  return i
}

/** 从 [ 或 { 开始，返回与之配对的括号之后的下标。 */
function blockEnd(text: string, start: number): number {
  let depth = 0
  let i = start
  while (i < text.length) {
    const ch = text[i]
    if (ch === '"') i = stringEnd(text, i)
    else if (ch === '/' && commentEnd(text, i) > i) i = commentEnd(text, i)
    else {
      if (ch === '[' || ch === '{') depth += 1
      if (ch === ']' || ch === '}') depth -= 1
      i += 1
      if (depth === 0) return i
    }
  }
  return text.length
}

/** 从值的第一个字符开始，返回值结束之后的下标。 */
function valueEnd(text: string, start: number): number {
  const ch = text[start]
  if (ch === '[' || ch === '{') return blockEnd(text, start)
  if (ch === '"') return stringEnd(text, start)
  return start + (/^[^,}\]\s/]+/.exec(text.slice(start))?.[0].length ?? 0)
}

export function lineIndent(text: string, at: number): string {
  const lineStart = text.lastIndexOf('\n', at) + 1
  return /^[ \t]*/.exec(text.slice(lineStart))?.[0] ?? ''
}

/** 根对象的 { 所在下标；不是对象时返回 -1。 */
export function rootStart(text: string): number {
  const i = skip(text, text.charCodeAt(0) === 0xfeff ? 1 : 0)
  return text[i] === '{' ? i : -1
}

/** 对象（从它的 { 开始）中 key 的值所在区间；没有这个键时返回 null。 */
export function memberValue(text: string, objectStart: number, key: string): ValueSpan | null {
  if (text[objectStart] !== '{') return null
  let i = objectStart + 1
  while (i < text.length) {
    i = skip(text, i)
    if (text[i] !== '"') return null
    const keyEnd = stringEnd(text, i)
    const name = JSON.parse(text.slice(i, keyEnd)) as string
    const start = skip(text, skip(text, keyEnd) + 1)
    const end = valueEnd(text, start)
    if (name === key) return { start, end, indent: lineIndent(text, i) }
    i = skip(text, end)
    if (text[i] !== ',') return null
    i += 1
  }
  return null
}

/** 数组（从它的 [ 开始）中各元素的区间。 */
export function arrayItems(text: string, arrayStart: number): ValueSpan[] {
  if (text[arrayStart] !== '[') return []
  const items: ValueSpan[] = []
  let i = skip(text, arrayStart + 1)
  while (i < text.length && text[i] !== ']') {
    const end = valueEnd(text, i)
    items.push({ start: i, end, indent: lineIndent(text, i) })
    i = skip(text, end)
    if (text[i] !== ',') break
    i = skip(text, i + 1)
  }
  return items
}

/** 对象或数组的 } / ] 之前插入内容时，最后一个有意义字符的下标（之后接逗号或直接插入）。 */
export function lastBefore(text: string, close: number): number {
  let last = close - 1
  while (last >= 0 && SPACE.test(text[last] ?? '')) last -= 1
  return last
}

/** 数字数组写成一行，其余按两格缩进展开。 */
export function format(value: unknown, indent: string): string {
  const inner = `${indent}  `
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v === 'number')) return `[${value.join(', ')}]`
    if (!value.length) return '[]'
    return `[\n${value.map((v) => inner + format(v, inner)).join(',\n')}\n${indent}]`
  }
  const obj = asObject(value)
  if (!obj) return JSON.stringify(value)
  const entries = Object.entries(obj)
  if (!entries.length) return '{}'
  const lines = entries.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${format(v, inner)}`)
  return `{\n${lines.join(',\n')}\n${indent}}`
}

/** 一处文本替换；多处替换按起点从后往前应用，前面的下标不受影响。 */
export interface TextEdit {
  readonly start: number
  readonly end: number
  readonly text: string
}

export function applyEdits(text: string, edits: readonly TextEdit[]): string {
  return [...edits]
    .sort((a, b) => b.start - a.start)
    .reduce((out, e) => out.slice(0, e.start) + e.text + out.slice(e.end), text)
}
