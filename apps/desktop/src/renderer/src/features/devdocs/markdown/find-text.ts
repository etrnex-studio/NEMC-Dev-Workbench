/** 页内查找：在一段 DOM 的文字中找出全部匹配（不区分大小写，可以跨越加粗、链接等行内元素）。 */

/** 匹配太多时只取前面这些，避免长页面上卡顿。 */
export const MAX_MATCHES = 1000

/** 匹配在第几段文字的第几个字符。 */
interface Point {
  readonly piece: number
  readonly offset: number
}

/** 一处匹配：起点与终点（终点不含）。 */
export interface TextMatch {
  readonly start: Point
  readonly end: Point
}

/** 全文中的位置 → 所在的段与段内偏移；starts 为各段在全文中的起点。 */
function locate(starts: readonly number[], at: number): Point {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if ((starts[mid] ?? 0) <= at) low = mid
    else high = mid - 1
  }
  return { piece: low, offset: at - (starts[low] ?? 0) }
}

/** 把各段文字首尾相接后查找，匹配可以跨段；不重叠，最多 MAX_MATCHES 处。 */
export function matchPieces(pieces: readonly string[], query: string): TextMatch[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  const starts: number[] = []
  let text = ''
  for (const piece of pieces) {
    starts.push(text.length)
    // 少数字符转小写后长度会变，这样的段保持原样，保证偏移与原文一致
    const lower = piece.toLowerCase()
    text += lower.length === piece.length ? lower : piece
  }
  const matches: TextMatch[] = []
  for (let at = text.indexOf(needle); at !== -1 && matches.length < MAX_MATCHES;) {
    const last = locate(starts, at + needle.length - 1)
    matches.push({ start: locate(starts, at), end: { ...last, offset: last.offset + 1 } })
    at = text.indexOf(needle, at + needle.length)
  }
  return matches
}

export function findRanges(root: Node, query: string): Range[] {
  const walker = root.ownerDocument?.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  if (!walker) return []
  const nodes: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text)
  return matchPieces(
    nodes.map((n) => n.nodeValue ?? ''),
    query
  ).flatMap(({ start, end }) => {
    const from = nodes[start.piece]
    const to = nodes[end.piece]
    if (!from || !to) return []
    const range = new Range()
    range.setStart(from, start.offset)
    range.setEnd(to, end.offset)
    return [range]
  })
}
