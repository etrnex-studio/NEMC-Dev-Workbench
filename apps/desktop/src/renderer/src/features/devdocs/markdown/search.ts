/** 部分内搜索：在页面标题与小节标题中查找（与官网自带搜索的范围相同），按匹配程度排序。 */
import type { DocPageEntry } from '../../../../../shared/dto/devdocs'

export interface DocHit {
  readonly path: string
  readonly title: string
  /** 命中的小节标题；命中页面标题时为 null。 */
  readonly heading: string | null
}

function score(text: string, words: readonly string[]): number {
  const lower = text.toLowerCase()
  if (!words.every((w) => lower.includes(w))) return 0
  const joined = words.join(' ')
  if (lower === joined) return 3
  return lower.startsWith(words[0] ?? '') ? 2 : 1
}

export function searchDocs(pages: readonly DocPageEntry[], query: string, limit = 40): DocHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const hits: (DocHit & { rank: number })[] = []
  for (const page of pages) {
    const own = score(page.title, words)
    if (own) hits.push({ path: page.path, title: page.title, heading: null, rank: own + 3 })
    for (const header of page.headers) {
      const rank = score(header.title, words)
      if (rank) hits.push({ path: page.path, title: page.title, heading: header.title, rank })
    }
  }
  return hits
    .sort((a, b) => b.rank - a.rank)
    .slice(0, limit)
    .map(({ path, title, heading }) => ({ path, title, heading }))
}
