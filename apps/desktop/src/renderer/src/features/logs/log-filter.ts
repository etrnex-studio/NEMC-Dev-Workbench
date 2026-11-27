/** 日志窗口的过滤与查找：普通文本或正则、区分大小写；Traceback 的后续行与它同属错误。 */
import type { LogLine } from '../../../../shared/dto/logs'
import { levelsOf, type LogLevel } from '../../../../shared/log-level'

export interface ShownLine extends LogLine {
  readonly level: LogLevel
}

/** 给新的一批行定级；previous 为上一批最后一行的级别（续接 Traceback）。 */
export function classify(lines: readonly LogLine[], previous: LogLevel | null): ShownLine[] {
  const levels = levelsOf(
    lines.map((line) => line.text),
    previous
  )
  return lines.map((line, i) => ({ ...line, level: levels[i] ?? 'plain' }))
}

export interface LogQuery {
  readonly text: string
  readonly regex: boolean
  readonly caseSensitive: boolean
}

export type Matcher = RegExp | null

/** 查找条件 → 正则；为空时为 null；正则写错时为 'invalid'。 */
export function matcherOf(q: LogQuery): Matcher | 'invalid' {
  if (!q.text) return null
  const source = q.regex ? q.text : q.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  try {
    return new RegExp(source, q.caseSensitive ? 'g' : 'gi')
  } catch {
    return 'invalid'
  }
}

/** 一行里的匹配区间；最多 50 处，空匹配跳过。 */
export function rangesIn(text: string, matcher: Matcher): [number, number][] {
  if (!matcher) return []
  const ranges: [number, number][] = []
  matcher.lastIndex = 0
  for (let m = matcher.exec(text); m && ranges.length < 50; m = matcher.exec(text)) {
    if (m[0].length === 0) {
      matcher.lastIndex += 1
      continue
    }
    ranges.push([m.index, m.index + m[0].length])
  }
  return ranges
}

/** 按区间把一行切成普通段与命中段，供模板渲染高亮。 */
export function pieces(text: string, ranges: readonly [number, number][]) {
  const out: { text: string; hit: boolean }[] = []
  let at = 0
  for (const [start, end] of ranges) {
    if (start > at) out.push({ text: text.slice(at, start), hit: false })
    out.push({ text: text.slice(start, end), hit: true })
    at = end
  }
  if (at < text.length) out.push({ text: text.slice(at), hit: false })
  return out
}

export interface ViewOptions {
  readonly errorsOnly: boolean
  /** 只显示命中查找条件的行。 */
  readonly onlyMatches: boolean
}

export function visibleLines(
  lines: readonly ShownLine[],
  matcher: Matcher,
  options: ViewOptions
): ShownLine[] {
  return lines.filter((line) => {
    if (options.errorsOnly && line.level !== 'error') return false
    if (options.onlyMatches && matcher) return rangesIn(line.text, matcher).length > 0
    return true
  })
}
