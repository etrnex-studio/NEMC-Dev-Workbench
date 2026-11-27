import type { DirEntry } from './ports'

/** 按名称排序，使扫描结果与端口实现的列举顺序无关。 */
export function sortByName(entries: readonly DirEntry[]): DirEntry[] {
  return [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/** 排序后的子目录名，跳过 skip 中的名称（不区分大小写）。 */
export function dirNames(entries: readonly DirEntry[], skip: ReadonlySet<string>): string[] {
  return sortByName(entries)
    .filter((e) => e.kind === 'dir' && !skip.has(e.name.toLowerCase()))
    .map((e) => e.name)
}

export function hasEntry(
  entries: readonly DirEntry[],
  name: string,
  kind: DirEntry['kind']
): boolean {
  const lower = name.toLowerCase()
  return entries.some((e) => e.kind === kind && e.name.toLowerCase() === lower)
}
