/** 关键词高亮：按不区分大小写的匹配把文本切成片段。 */
export interface HighlightPart {
  readonly text: string
  readonly hit: boolean
}

export function splitHighlight(text: string, keyword: string): HighlightPart[] {
  const key = keyword.trim().toLowerCase()
  if (!key) return [{ text, hit: false }]
  const parts: HighlightPart[] = []
  const lower = text.toLowerCase()
  let from = 0
  for (let at = lower.indexOf(key); at >= 0; at = lower.indexOf(key, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), hit: false })
    parts.push({ text: text.slice(at, at + key.length), hit: true })
    from = at + key.length
  }
  if (from < text.length) parts.push({ text: text.slice(from), hit: false })
  return parts
}
