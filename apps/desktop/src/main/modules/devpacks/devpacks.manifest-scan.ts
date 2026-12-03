/** 零大对象分配的清单 md5 表流式扫描器：逐对读取 "md5": { k: v }，避免 JSON.parse 构造数万属性字典撑爆主进程 V8 堆。 */

const BOM = 0xfeff

interface Cursor {
  readonly text: string
  pos: number
}

function skipWs(c: Cursor): void {
  const { text } = c
  while (c.pos < text.length) {
    const ch = text.charCodeAt(c.pos)
    if (ch === 32 || ch === 9 || ch === 10 || ch === 13) c.pos += 1
    else break
  }
}

function readJsonString(c: Cursor): string | null {
  skipWs(c)
  const { text } = c
  if (text.charCodeAt(c.pos) !== 34) return null
  const start = c.pos
  c.pos += 1
  let escaped = false
  while (c.pos < text.length) {
    const ch = text.charCodeAt(c.pos)
    if (ch === 92) {
      escaped = true
      c.pos += 2
      continue
    }
    if (ch === 34) {
      const end = c.pos
      c.pos += 1
      if (!escaped) return text.slice(start + 1, end)
      try {
        return JSON.parse(text.slice(start, end + 1)) as string
      } catch {
        return null
      }
    }
    if (ch < 32) return null
    c.pos += 1
  }
  return null
}

function skipPrimitive(c: Cursor): boolean {
  const { text } = c
  const start = c.pos
  while (c.pos < text.length) {
    const ch = text.charCodeAt(c.pos)
    if (ch === 44 || ch === 125 || ch === 93 || ch === 32 || ch === 9 || ch === 10 || ch === 13) {
      break
    }
    c.pos += 1
  }
  return c.pos > start
}

function skipContainer(c: Cursor, openCh: number, closeCh: number): boolean {
  const { text } = c
  let depth = 0
  while (c.pos < text.length) {
    const ch = text.charCodeAt(c.pos)
    if (ch === 34) {
      if (readJsonString(c) === null) return false
      continue
    }
    if (ch === openCh) depth += 1
    else if (ch === closeCh) {
      depth -= 1
      c.pos += 1
      if (depth === 0) return true
      continue
    }
    c.pos += 1
  }
  return false
}

function skipJsonValue(c: Cursor): boolean {
  skipWs(c)
  const ch = c.text.charCodeAt(c.pos)
  if (ch === 34) return readJsonString(c) !== null
  if (ch === 123) return skipContainer(c, 123, 125)
  if (ch === 91) return skipContainer(c, 91, 93)
  return skipPrimitive(c)
}

function readMd5Object(c: Cursor, onEntry: (key: string, value: string | null) => void): boolean {
  skipWs(c)
  if (c.text.charCodeAt(c.pos) !== 123) return false
  c.pos += 1
  skipWs(c)
  if (c.text.charCodeAt(c.pos) === 125) {
    c.pos += 1
    return true
  }
  while (c.pos < c.text.length) {
    const key = readJsonString(c)
    if (key === null) return false
    skipWs(c)
    if (c.text.charCodeAt(c.pos) !== 58) return false
    c.pos += 1
    skipWs(c)
    if (c.text.charCodeAt(c.pos) === 34) {
      const val = readJsonString(c)
      if (val === null) return false
      onEntry(key, val)
    } else {
      if (!skipJsonValue(c)) return false
      onEntry(key, null)
    }
    skipWs(c)
    const sep = c.text.charCodeAt(c.pos)
    if (sep === 44) {
      c.pos += 1
      continue
    }
    if (sep === 125) {
      c.pos += 1
      return true
    }
    return false
  }
  return false
}

function consumeTopField(
  c: Cursor,
  onEntry: (key: string, value: string | null) => void
): 'md5' | 'other' | null {
  const key = readJsonString(c)
  if (key === null) return null
  skipWs(c)
  if (c.text.charCodeAt(c.pos) !== 58) return null
  c.pos += 1
  if (key === 'md5') return readMd5Object(c, onEntry) ? 'md5' : null
  return skipJsonValue(c) ? 'other' : null
}

/** 扫描顶层 JSON 对象中的 "md5" 子对象，逐项回调 (key, stringValueOrNull)；格式异常或缺少 md5 表时返回 false。 */
export function scanMd5ObjectEntries(
  rawText: string,
  onEntry: (key: string, value: string | null) => void
): boolean {
  const c: Cursor = { text: rawText, pos: rawText.charCodeAt(0) === BOM ? 1 : 0 }
  skipWs(c)
  if (c.text.charCodeAt(c.pos) !== 123) return false
  c.pos += 1
  skipWs(c)
  if (c.text.charCodeAt(c.pos) === 125) return false
  let foundMd5 = false
  while (c.pos < c.text.length) {
    const field = consumeTopField(c, onEntry)
    if (!field) return false
    if (field === 'md5') foundMd5 = true
    skipWs(c)
    const sep = c.text.charCodeAt(c.pos)
    if (sep === 44) {
      c.pos += 1
      continue
    }
    if (sep !== 125) return false
    c.pos += 1
    skipWs(c)
    return foundMd5 && c.pos === c.text.length
  }
  return false
}
