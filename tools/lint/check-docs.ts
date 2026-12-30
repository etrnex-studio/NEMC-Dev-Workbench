/**
 * 对外文档体检：校验体积、单行/表格单元格长度与相对 Markdown 链接有效性。
 * 规则见 docs/conventions/documentation.md §2.1。
 */
import { existsSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { trackedFiles } from './tracked-files.ts'

const DOC_SCOPE = /^(AGENTS|README|CONTRIBUTING)\.md$|^docs\/.*\.md$/
const INTERNAL_PREFIX = /^docs\/internal\//
const MAX_BYTES = 100 * 1024
const MAX_LINE_CHARS = 1300
const MAX_CELL_CHARS = 1000
const INTERNAL_LINK_ALLOWLIST = new Set(['AGENTS.md::docs/internal/roadmap.md'])

const FENCE_OPEN_RE = /^\s*(`{3,}|~{3,})/
const FENCE_CLOSE_RE = /^\s*(`{3,}|~{3,})\s*$/
const TABLE_SEP_RE = /^\s*\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/
const URL_RE = /https?:\/\//
const LINK_RE = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g
const EXTERNAL_TARGET_RE = /^(https?:|mailto:|file:|data:|#)/i

interface FenceState {
  char: string
  len: number
}

function updateFence(line: string, current: FenceState | null): FenceState | null {
  if (!current) {
    const match = FENCE_OPEN_RE.exec(line)
    if (!match) return null
    const marker = match[1] ?? ''
    return { char: marker[0] ?? '`', len: marker.length }
  }
  const match = FENCE_CLOSE_RE.exec(line)
  if (!match) return current
  const marker = match[1] ?? ''
  if (marker[0] === current.char && marker.length >= current.len) return null
  return current
}

function checkTableCells(file: string, lineNo: number, line: string): string[] {
  const trimmed = line.trim()
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|') || TABLE_SEP_RE.test(trimmed)) return []
  const cells = trimmed.replace(/\\\|/g, '  ').slice(1, -1).split('|')
  const findings: string[] = []
  for (const cell of cells) {
    const len = cell.trim().length
    if (len > MAX_CELL_CHARS) {
      findings.push(`${file}:${lineNo}  表格单元格长度 ${len}，超过上限 ${MAX_CELL_CHARS}`)
    }
  }
  return findings
}

function normalizeTarget(rawTarget: string): string | null {
  const stripped = rawTarget.replace(/^<|>$/g, '')
  if (!stripped || EXTERNAL_TARGET_RE.test(stripped) || stripped.includes('…')) return null
  const withoutHash = stripped.split('#')[0]?.split('?')[0] ?? ''
  if (!withoutHash) return null
  try {
    return decodeURIComponent(withoutHash)
  } catch {
    return withoutHash
  }
}

function checkLinks(file: string, lineNo: number, line: string): string[] {
  const cleaned = line.replace(/`[^`]*`/g, '')
  const findings: string[] = []
  const baseDir = posix.dirname(file)
  for (const match of cleaned.matchAll(LINK_RE)) {
    const rawTarget = match[1] ?? ''
    const cleanTarget = normalizeTarget(rawTarget)
    if (!cleanTarget) continue
    const resolved = posix.normalize(posix.join(baseDir, cleanTarget))
    if (INTERNAL_LINK_ALLOWLIST.has(`${file}::${resolved}`)) continue
    if (INTERNAL_PREFIX.test(resolved)) {
      findings.push(`${file}:${lineNo}  对外文档不得链接内部文档：${rawTarget}`)
      continue
    }
    if (!existsSync(resolved)) {
      findings.push(`${file}:${lineNo}  失效相对链接：${rawTarget}（解析为 ${resolved}）`)
    }
  }
  return findings
}

function checkDocFile(file: string): string[] {
  const raw = readFileSync(file, 'utf8')
  const findings: string[] = []
  const bytes = Buffer.byteLength(raw, 'utf8')
  if (bytes > MAX_BYTES) {
    findings.push(
      `${file}:1  文件体积 ${(bytes / 1024).toFixed(1)} KB，超过上限 ${MAX_BYTES / 1024} KB`
    )
  }
  let fence: FenceState | null = null
  const lines = raw.split(/\r?\n/)
  lines.forEach((line, index) => {
    const nextFence = updateFence(line, fence)
    if (nextFence !== fence) {
      fence = nextFence
      return
    }
    if (fence) return
    const lineNo = index + 1
    if (!TABLE_SEP_RE.test(line) && !URL_RE.test(line) && line.length > MAX_LINE_CHARS) {
      findings.push(`${file}:${lineNo}  单行长度 ${line.length}，超过上限 ${MAX_LINE_CHARS}`)
    }
    findings.push(...checkTableCells(file, lineNo, line))
    findings.push(...checkLinks(file, lineNo, line))
  })
  return findings
}

const files = trackedFiles().filter((f) => DOC_SCOPE.test(f) && !INTERNAL_PREFIX.test(f))
const findings = files.flatMap(checkDocFile)

for (const item of findings) console.log(item)
console.log(
  findings.length
    ? `\n文档体检：${findings.length} 处不符合规范`
    : `文档体检通过（${files.length} 个文件）`
)
process.exitCode = findings.length ? 1 : 0
