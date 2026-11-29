/** 命令面板的纯匹配逻辑：前缀解析、多词评分与最近使用记录。 */
import type { PalettePrefix } from './palette-types'

const RECENT_KEY = 'nw.palette.recent'
const MAX_RECENT = 6

const PREFIX_MAP: Readonly<Record<string, PalettePrefix>> = {
  '>': '>',
  '＞': '>',
  '@': '@',
  '＠': '@',
  '?': '?',
  '？': '?'
}

export interface ParsedPaletteQuery {
  readonly prefix: PalettePrefix
  readonly text: string
}

export interface MatchCandidate {
  readonly title: string
  readonly subtitle?: string
  readonly keywords?: readonly string[]
}

interface LowerCandidate {
  readonly title: string
  readonly subtitle: string
  readonly keywords: readonly string[]
}

/** 解析输入开头的前缀符（支持全角符号），返回模式与剩余搜索词。 */
export function parsePaletteQuery(raw: string): ParsedPaletteQuery {
  const trimmed = raw.trimStart()
  const first = trimmed[0] ?? ''
  const prefix = PREFIX_MAP[first] ?? ''
  if (!prefix) return { prefix: '', text: raw.trim() }
  return { prefix, text: trimmed.slice(1).trim() }
}

function isSubsequence(needle: string, haystack: string): boolean {
  let i = 0
  for (let j = 0; j < haystack.length && i < needle.length; j += 1) {
    if (haystack[j] === needle[i]) i += 1
  }
  return i === needle.length
}

function scoreTerm(term: string, candidate: LowerCandidate): number {
  const { title, subtitle, keywords } = candidate
  if (title === term) return 120
  if (title.startsWith(term)) return 85
  if (title.includes(term)) return 55
  if (keywords.some((k) => k === term || k.startsWith(term))) return 42
  if (subtitle.includes(term) || keywords.some((k) => k.includes(term))) return 24
  if (term.length >= 2 && isSubsequence(term, title)) return 12
  return 0
}

/** 计算候选项与查询词的相关度，返回 0 表示不匹配。 */
export function scorePaletteMatch(query: string, candidate: MatchCandidate): number {
  const cleaned = query.trim().toLowerCase()
  if (!cleaned) return 1
  const terms = cleaned.split(/\s+/).filter(Boolean)
  const lowered: LowerCandidate = {
    title: candidate.title.toLowerCase(),
    subtitle: (candidate.subtitle ?? '').toLowerCase(),
    keywords: (candidate.keywords ?? []).map((k) => k.toLowerCase())
  }
  let total = 0
  for (const term of terms) {
    const score = scoreTerm(term, lowered)
    if (score === 0) return 0
    total += score
  }
  return total
}

function storageOrDefault(storage?: Storage): Storage | null {
  if (storage) return storage
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function loadRecentIds(storage?: Storage): string[] {
  const target = storageOrDefault(storage)
  if (!target) return []
  try {
    const raw = target.getItem(RECENT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENT)
  } catch {
    return []
  }
}

export function recordRecentId(id: string, storage?: Storage): string[] {
  const next = [id, ...loadRecentIds(storage).filter((item) => item !== id)].slice(0, MAX_RECENT)
  const target = storageOrDefault(storage)
  if (target) {
    try {
      target.setItem(RECENT_KEY, JSON.stringify(next))
    } catch {
      // 存储不可用时退回内存状态
    }
  }
  return next
}
