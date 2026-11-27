const UUID =
  /(?<![0-9A-Za-z-])[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?![0-9A-Za-z-])/gi

/**
 * 在文本层面替换完整的 UUID（不区分大小写），注释、格式与键序保持不变。
 * map 的键为旧 UUID，值为新 UUID；不在 map 中的 UUID 原样保留。
 */
export function replaceUuids(text: string, map: Readonly<Record<string, string>>): string {
  const lookup = new Map(Object.entries(map).map(([from, to]) => [from.toLowerCase(), to]))
  if (lookup.size === 0) return text
  return text.replace(UUID, (found) => lookup.get(found.toLowerCase()) ?? found)
}
