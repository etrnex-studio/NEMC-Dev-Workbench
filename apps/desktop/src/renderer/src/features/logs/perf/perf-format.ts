/** 性能分析的数值显示：纳秒换成合适的单位，占比为百分数。 */
import type { PerfNode } from '../../../../../shared/dto/logs'

export function formatNs(ns: number): string {
  if (ns >= 1e9) return `${(ns / 1e9).toFixed(2)} s`
  if (ns >= 1e6) return `${(ns / 1e6).toFixed(2)} ms`
  if (ns >= 1e3) return `${(ns / 1e3).toFixed(1)} µs`
  return `${Math.round(ns)} ns`
}

export const percentOf = (part: number, whole: number): number =>
  whole > 0 ? Math.min(100, (part / whole) * 100) : 0

export const formatPercent = (p: number): string =>
  p >= 10 ? `${p.toFixed(0)}%` : `${p.toFixed(1)}%`

export const formatCount = (n: number): string => n.toLocaleString()

/** 源码位置只显示文件名与行号；没有位置时为空。 */
export function locationOf(file: string, line: number): string {
  if (!file) return ''
  const name = file.split(/[\\/]/).at(-1) ?? file
  return line > 0 ? `${name}:${line}` : name
}

/** 热路径：从各根节点起每层取耗时最多的子节点，返回经过的节点（用来默认展开）。 */
export function hotPath(roots: readonly PerfNode[], depth: number): PerfNode[] {
  const path: PerfNode[] = []
  let level = roots
  for (let i = 0; i < depth && level.length > 0; i += 1) {
    const top = level.reduce((a, b) => (b.total > a.total ? b : a))
    path.push(top)
    level = top.children
  }
  return path
}
