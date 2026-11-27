/** 按位置换掉包自己的 UUID（header 与各模块），注释、键序与缩进保持不变。 */
import { asObject, readString } from './json-read'
import { applyEdits, arrayItems, memberValue, rootStart, type TextEdit } from './json-span'
import { parseJsonc } from './jsonc'

export interface PackUuidRewrite {
  readonly text: string
  /** 原 header uuid（小写）与新的。 */
  readonly from: string
  readonly to: string
  /** 一起换掉的模块 uuid 个数。 */
  readonly modules: number
}

/** 字符串值的区间；值不是非空字符串时为 null。 */
function uuidSpan(text: string, objectStart: number): { start: number; end: number } | null {
  const span = memberValue(text, objectStart, 'uuid')
  if (!span || text[span.start] !== '"') return null
  return readString(parseJsonc(text.slice(span.start, span.end))).trim() ? span : null
}

/** header 与各模块的 uuid 换成 fresh 给出的新值；无法解析、没有 header 或 header 没有 uuid 时返回 null。 */
export function editPackUuids(text: string, fresh: () => string): PackUuidRewrite | null {
  if (!asObject(parseJsonc(text))) return null
  const root = rootStart(text)
  const header = root < 0 ? null : memberValue(text, root, 'header')
  if (!header || text[header.start] !== '{') return null
  const own = uuidSpan(text, header.start)
  if (!own) return null
  const from = readString(parseJsonc(text.slice(own.start, own.end)))
    .trim()
    .toLowerCase()
  const to = fresh()
  const edits: TextEdit[] = [{ ...own, text: JSON.stringify(to) }]
  const modules = memberValue(text, root, 'modules')
  for (const item of modules ? arrayItems(text, modules.start) : []) {
    const span = text[item.start] === '{' ? uuidSpan(text, item.start) : null
    if (span) edits.push({ ...span, text: JSON.stringify(fresh()) })
  }
  return { text: applyEdits(text, edits), from, to, modules: edits.length - 1 }
}
