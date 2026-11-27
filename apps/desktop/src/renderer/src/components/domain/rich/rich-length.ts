/** 富文本的字数与空判断，规则与网页端一致：Quill 的长度减 1（每段字符数加图片数，段与段之间计 1）。 */
const ENTITIES: Readonly<Record<string, string>> = {
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' '
}

const plain = (html: string): string =>
  html.replace(/<[^>]*>/g, '').replace(/&(lt|gt|amp|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m)

export const richImageCount = (html: string): number => html.match(/<img\b/gi)?.length ?? 0

export function richLength(html: string): number {
  const lines = html.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) ?? (html ? [html] : [])
  if (lines.length === 0) return 0
  const chars = lines.reduce((n, line) => n + plain(line).length + richImageCount(line), 0)
  return chars + lines.length - 1
}

export const richEmpty = (html: string): boolean =>
  richImageCount(html) === 0 && plain(html).trim() === ''
