import { clampText } from '../config/workbench-limits'

const MAX_LENGTH = 48
const FALLBACK = 'project'
/** 字母、数字、组合符号与 `._-` 之外的字符（含空白、控制字符与各系统的非法字符）。 */
const UNSAFE = /[^\p{L}\p{N}\p{M}._-]+/gu
const DASHES = /-{2,}/g
const EDGES = /^[.\s-]+|[.\s-]+$/g
const LEADING_NAME = /^[^.]*/
/** Windows 保留设备名；带扩展名（NUL.txt）同样保留。 */
const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i

const trimEdges = (text: string): string => text.replace(EDGES, '')

function sanitize(name: string): string {
  const replaced = name.normalize('NFC').replace(UNSAFE, '-').replace(DASHES, '-')
  const base = trimEdges(replaced)
  const safe = RESERVED.test(LEADING_NAME.exec(base)?.[0] ?? '')
    ? base.replace(LEADING_NAME, (head) => `${head}_`)
    : base
  return trimEdges(clampText(safe, MAX_LENGTH))
}

/** 由项目名生成可在各系统使用的目录名；与 taken 重名（不区分大小写）时追加 -2、-3…… */
export function safeDirName(name: string, taken: ReadonlySet<string>): string {
  const base = sanitize(name) || FALLBACK
  const used = new Set([...taken].map((t) => t.toLowerCase()))
  if (!used.has(base.toLowerCase())) return base
  for (let n = 2; n <= used.size + 2; n += 1) {
    const suffix = `-${n}`
    const candidate = trimEdges(clampText(base, MAX_LENGTH - suffix.length)) + suffix
    if (!used.has(candidate.toLowerCase())) return candidate
  }
  return `${FALLBACK}-${used.size + 3}`
}
