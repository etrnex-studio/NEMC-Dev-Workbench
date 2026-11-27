/**
 * 改写 manifest 的 header：名称、描述、版本与最低引擎版本；改版本时，modules 中与原版本相同的版本一起改。
 * 只替换这些值，注释、键序与缩进保持不变；版本沿用原来的写法（数组或 "1.0.0" 字符串）。
 */
import { asObject, readVersion } from './json-read'
import {
  applyEdits,
  arrayItems,
  format,
  lastBefore,
  lineIndent,
  memberValue,
  rootStart,
  skip,
  type TextEdit,
  type ValueSpan
} from './json-span'
import { parseJsonc } from './jsonc'

export interface HeaderChange {
  readonly name?: string
  readonly description?: string
  readonly version?: readonly number[]
  readonly minEngineVersion?: readonly number[]
}

const KEYS: readonly (readonly [keyof HeaderChange, string])[] = [
  ['name', 'name'],
  ['description', 'description'],
  ['version', 'version'],
  ['minEngineVersion', 'min_engine_version']
]

const sameVersion = (a: unknown, b: readonly number[]): boolean =>
  JSON.stringify(readVersion(a)) === JSON.stringify(b)

/** 新值的写法：版本按原值是字符串还是数组决定，其余按 JSON。 */
function written(value: string | readonly number[], current: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value)
  return typeof current === 'string' ? JSON.stringify(value.join('.')) : format(value, '')
}

function unchanged(value: string | readonly number[], current: unknown): boolean {
  return typeof value === 'string' ? value === current : sameVersion(current, value)
}

/** header 里没有的键：插到 } 之前，缩进与第一个键对齐。 */
function insertion(text: string, header: ValueSpan, entries: readonly string[]): TextEdit {
  const first = skip(text, header.start + 1)
  const inner = text[first] === '"' ? lineIndent(text, first) : `${header.indent}  `
  const last = lastBefore(text, header.end - 1)
  const comma = text[last] === ',' || text[last] === '{' ? '' : ','
  return {
    start: last + 1,
    end: last + 1,
    text: `${comma}\n${inner}${entries.join(`,\n${inner}`)}`
  }
}

/** modules 中版本与 header 原版本相同的，换成新版本。 */
function moduleVersions(
  text: string,
  versions: { readonly from: readonly number[]; readonly to: readonly number[] }
): TextEdit[] {
  const modules = memberValue(text, rootStart(text), 'modules')
  if (!modules || !versions.from.length) return []
  return arrayItems(text, modules.start).flatMap((item) => {
    const span = memberValue(text, item.start, 'version')
    if (!span) return []
    const current = parseJsonc(text.slice(span.start, span.end))
    if (!sameVersion(current, versions.from)) return []
    return [{ start: span.start, end: span.end, text: written(versions.to, current) }]
  })
}

/** header 中各字段的替换；header 里没有的键一起插到末尾。 */
function fieldEdits(
  text: string,
  header: { readonly value: Readonly<Record<string, unknown>>; readonly span: ValueSpan },
  change: HeaderChange
): TextEdit[] {
  const edits: TextEdit[] = []
  const missing: string[] = []
  for (const [field, key] of KEYS) {
    const value = change[field]
    const current = header.value[key]
    if (value === undefined || unchanged(value, current)) continue
    const member = memberValue(text, header.span.start, key)
    if (member) edits.push({ ...member, text: written(value, current) })
    else missing.push(`${JSON.stringify(key)}: ${written(value, undefined)}`)
  }
  return missing.length ? [...edits, insertion(text, header.span, missing)] : edits
}

/** 返回新的文本；没有 header 对象时返回 null，没有变化时原样返回。 */
export function editHeader(text: string, change: HeaderChange): string | null {
  const header = asObject(asObject(parseJsonc(text))?.['header'])
  const start = rootStart(text)
  const span = start < 0 ? null : memberValue(text, start, 'header')
  if (!header || !span || text[span.start] !== '{') return null
  const edits = fieldEdits(text, { value: header, span }, change)
  if (change.version && !unchanged(change.version, header['version'])) {
    edits.push(
      ...moduleVersions(text, { from: readVersion(header['version']), to: change.version })
    )
  }
  return edits.length ? applyEdits(text, edits) : text
}
