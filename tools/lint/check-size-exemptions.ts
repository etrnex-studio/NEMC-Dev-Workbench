/**
 * 行数豁免体检：校验 tools/lint/size-exemptions.json，并禁止源码内联 eslint-disable max-lines。
 * 规则见 docs/conventions/engineering.md §5。
 */
import { existsSync, readFileSync } from 'node:fs'
import { trackedFiles } from './tracked-files.ts'

const MANIFEST_PATH = 'tools/lint/size-exemptions.json'
const HARD_MAX_LINES = 650
const DEFAULT_CODE_MAX = 400
const DEFAULT_VUE_MAX = 500
const MIN_REASON_LEN = 8
const MIN_CJK_CHARS = 4

const VALID_CATEGORIES = new Set([
  'sfc-cohesion',
  'composition-root',
  'state-machine',
  'declarative-table',
  'render-pipeline'
])

const SOURCE_SCOPE = /^(apps|packages|tools)\/|^[^/]+\.(js|cjs|mjs)$/
const SOURCE_EXT = /\.(ts|vue|js|cjs|mjs)$/
const SOURCE_EXCLUDE = /\.test\.ts$|\.gen\.ts$|^tools\/lint\//
const LOCALE_FILE = /^apps\/desktop\/src\/renderer\/src\/i18n\/locales\/.*\.ts$/
const BLOCK_COMMENT_RE = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g
const LINE_DISABLE_MAX_LINES =
  /\/\/[^\n]*\beslint-disable(?:-next-line|-line)?\b[^\n]*\bmax-lines(?!-per-function)\b/
const BLOCK_DISABLE_MAX_LINES =
  /\beslint-disable(?:-next-line|-line)?\b[\s\S]*?\bmax-lines(?!-per-function)\b/

interface RawEntry {
  path?: unknown
  maxLines?: unknown
  category?: unknown
  reason?: unknown
}

function isPlainObject(value: unknown): value is RawEntry {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNormalizedRepoPath(path: string): boolean {
  return (
    !path.includes('\\') && !path.startsWith('/') && !path.startsWith('./') && !path.includes('..')
  )
}

function validatePath(path: unknown, tracked: Set<string>, seen: Set<string>): string[] {
  if (typeof path !== 'string' || !path.trim()) return ['path 必须是非空字符串']
  if (!isNormalizedRepoPath(path)) return [`path 须使用规范的仓库相对正斜杠路径：${path}`]
  if (!SOURCE_EXT.test(path)) return [`path 仅支持源码文件：${path}`]
  if (SOURCE_EXCLUDE.test(path) || LOCALE_FILE.test(path)) {
    return [`该文件本身不适用 max-lines，无需登记豁免：${path}`]
  }
  if (!existsSync(path) || !tracked.has(path)) return [`path 不存在或未受 Git 跟踪：${path}`]
  if (seen.has(path)) return [`重复登记的 path：${path}`]
  seen.add(path)
  return []
}

function validateMaxLines(maxLines: unknown, filePath: string): string[] {
  const base = filePath.endsWith('.vue') ? DEFAULT_VUE_MAX : DEFAULT_CODE_MAX
  if (typeof maxLines !== 'number' || !Number.isInteger(maxLines)) {
    return ['maxLines 必须是整数']
  }
  if (maxLines <= base || maxLines > HARD_MAX_LINES) {
    return [`maxLines 须位于 ${base + 1}..${HARD_MAX_LINES}（当前 ${maxLines}）`]
  }
  return []
}

function validateMeta(entry: RawEntry): string[] {
  const errors: string[] = []
  if (typeof entry.category !== 'string' || !VALID_CATEGORIES.has(entry.category)) {
    errors.push(`category 非法，可选值：${[...VALID_CATEGORIES].join(', ')}`)
  }
  const reason = typeof entry.reason === 'string' ? entry.reason.trim() : ''
  const cjkCount = (reason.match(/[\u4e00-\u9fff]/g) ?? []).length
  if (reason.length < MIN_REASON_LEN || cjkCount < MIN_CJK_CHARS) {
    errors.push(`reason 须为不少于 ${MIN_REASON_LEN} 字且含中文的内聚理由`)
  }
  return errors
}

function validateManifest(tracked: Set<string>): { findings: string[]; count: number } {
  if (!existsSync(MANIFEST_PATH)) {
    return { findings: [`缺少豁免清单：${MANIFEST_PATH}`], count: 0 }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'))
  } catch (err) {
    return { findings: [`${MANIFEST_PATH} JSON 解析失败：${String(err)}`], count: 0 }
  }
  if (!Array.isArray(parsed)) {
    return { findings: [`${MANIFEST_PATH} 顶层必须是 JSON 数组`], count: 0 }
  }
  const seen = new Set<string>()
  const findings: string[] = []
  parsed.forEach((item, index) => {
    const prefix = `${MANIFEST_PATH}#${index}`
    if (!isPlainObject(item)) {
      findings.push(`${prefix}  条目必须是对象`)
      return
    }
    const pathErrors = validatePath(item.path, tracked, seen)
    const filePath = typeof item.path === 'string' ? item.path : ''
    const errors = [
      ...pathErrors,
      ...validateMaxLines(item.maxLines, filePath),
      ...validateMeta(item)
    ]
    for (const msg of errors) findings.push(`${prefix}  ${msg}`)
  })
  return { findings, count: parsed.length }
}

function lineNumberAt(content: string, offset: number): number {
  let line = 1
  for (let i = 0; i < offset; i++) {
    if (content.charCodeAt(i) === 10) line++
  }
  return line
}

function scanFileInlineDisables(file: string): string[] {
  const content = readFileSync(file, 'utf8')
  const hitLines = new Set<number>()
  content.split(/\r?\n/).forEach((line, index) => {
    if (LINE_DISABLE_MAX_LINES.test(line)) hitLines.add(index + 1)
  })
  for (const match of content.matchAll(BLOCK_COMMENT_RE)) {
    if (BLOCK_DISABLE_MAX_LINES.test(match[0])) {
      hitLines.add(lineNumberAt(content, match.index ?? 0))
    }
  }
  return [...hitLines]
    .sort((a, b) => a - b)
    .map((line) => `${file}:${line}  禁止内联 eslint-disable max-lines，请改用 ${MANIFEST_PATH}`)
}

function scanInlineDisables(files: string[]): string[] {
  return files.flatMap(scanFileInlineDisables)
}

const allTracked = trackedFiles()
const trackedSet = new Set(allTracked)
const sourceFiles = allTracked.filter(
  (f) => SOURCE_SCOPE.test(f) && SOURCE_EXT.test(f) && !SOURCE_EXCLUDE.test(f)
)
const manifestResult = validateManifest(trackedSet)
const inlineHits = scanInlineDisables(sourceFiles)
const allFindings = [...manifestResult.findings, ...inlineHits]

for (const item of allFindings) console.log(item)
console.log(
  allFindings.length
    ? `\n豁免体检：${allFindings.length} 处不符合规范`
    : `豁免体检通过（清单 ${manifestResult.count} 条，扫描 ${sourceFiles.length} 个源码文件）`
)
process.exitCode = allFindings.length ? 1 : 0
