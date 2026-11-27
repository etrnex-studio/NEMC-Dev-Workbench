/**
 * 改写 manifest 的 dependencies：只重写这一个数组，注释、键序与其余缩进保持不变。
 * 以 module_name 声明的脚本模块依赖原样保留。
 */
import { asObject } from './json-read'
import {
  applyEdits,
  arrayItems,
  format,
  lastBefore,
  memberValue,
  rootStart,
  type TextEdit
} from './json-span'
import { parseJsonc } from './jsonc'
import type { ManifestDependency } from './manifest'

function uuidOf(entry: unknown): string | null {
  const uuid = asObject(entry)?.['uuid']
  return typeof uuid === 'string' ? uuid.trim().toLowerCase() : null
}

/** 把指向 from 的依赖换成 to，版本、位置与其余内容不变；不是 JSON 对象时返回 null，没有这条依赖时原样返回。 */
export function renameDependency(text: string, from: string, to: string): string | null {
  if (!asObject(parseJsonc(text))) return null
  const list = memberValue(text, rootStart(text), 'dependencies')
  const target = from.toLowerCase()
  const edits: TextEdit[] = []
  for (const item of list ? arrayItems(text, list.start) : []) {
    const span = text[item.start] === '{' ? memberValue(text, item.start, 'uuid') : null
    if (span && uuidOf({ uuid: parseJsonc(text.slice(span.start, span.end)) }) === target)
      edits.push({ ...span, text: JSON.stringify(to) })
  }
  return edits.length ? applyEdits(text, edits) : text
}

/** 新增或删除以 UUID 声明的依赖：已有且版本相同的不动，其余先删后追加；没有变化时原样返回。 */
export function editDependencies(
  text: string,
  change: { add: readonly ManifestDependency[]; remove: readonly string[] }
): string | null {
  const root = asObject(parseJsonc(text))
  if (!root) return null
  const current = Array.isArray(root['dependencies']) ? (root['dependencies'] as unknown[]) : []
  const same = (entry: unknown, dep: ManifestDependency): boolean =>
    uuidOf(entry) === dep.uuid.toLowerCase() &&
    JSON.stringify(asObject(entry)?.['version']) === JSON.stringify(dep.version)
  const pending = change.add.filter((dep) => !current.some((entry) => same(entry, dep)))
  const drop = new Set(
    [...change.remove, ...pending.map((d) => d.uuid)].map((u) => u.toLowerCase())
  )
  const kept = current.filter((entry) => !drop.has(uuidOf(entry) ?? ''))
  if (kept.length === current.length && !pending.length) return text
  const next = [...kept, ...pending.map((d) => ({ uuid: d.uuid, version: [...d.version] }))]
  const span = memberValue(text, rootStart(text), 'dependencies')
  if (span) return text.slice(0, span.start) + format(next, span.indent) + text.slice(span.end)
  if (!next.length) return text
  return insertDependencies(text, next)
}

/** 没有 dependencies 时插到根对象的末尾，缩进与 header 对齐。 */
function insertDependencies(text: string, list: readonly unknown[]): string | null {
  const header = memberValue(text, rootStart(text), 'header')
  const indent = header?.indent ?? '  '
  const close = text.lastIndexOf('}')
  if (close < 0) return null
  const last = lastBefore(text, close)
  const comma = text[last] === ',' || text[last] === '{' ? '' : ','
  const entry = `${comma}\n${indent}"dependencies": ${format(list, indent)}\n`
  return text.slice(0, last + 1) + entry + text.slice(close)
}
