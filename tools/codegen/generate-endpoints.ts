/**
 * 端点代码生成：catalog.json → endpoints.gen.ts，路径参数经 encodeURIComponent；带 --check 时只比对。
 * 表达式白名单见 docs/architecture/source-layout.md §5。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

interface CatalogEntry {
  board: string
  name: string
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | null
  methodVerified: boolean
  methodLabel: string
  expression: string
}

const ROOT = resolve(import.meta.dirname, '../..')
const CATALOG = resolve(ROOT, 'packages/nemc-api/src/endpoints/catalog.json')
const OUTPUT = resolve(ROOT, 'packages/nemc-api/src/endpoints/endpoints.gen.ts')
const PARAMS = ['e', 't', 'n', 'i'] as const
const STRING_LITERAL = /"(?:[^"\\]|\\.)*"/g
const SAFE_REST = /^[\setni+?:|()]*$/
const TOKEN = /"(?:[^"\\]|\\.)*"|\|\||[etni]|[+?:()]|\s+/g
const PARAM = /^[etni]$/
// 参数自带斜杠、作为一段路径拼进去的端点（数据分析的标签段，如 /adv/）；斜杠保留，其余字符照常编码
const PATH_FRAGMENTS = new Set([
  'getDayAnalysis',
  'getDaySumAnalysis',
  'getDayTopN',
  'getFansData',
  'getMonthAnalysis'
])

function assertSafe(entry: CatalogEntry): void {
  const rest = entry.expression.replace(STRING_LITERAL, '')
  if (!SAFE_REST.test(rest)) {
    throw new Error(`端点 ${entry.name} 的路径表达式包含不允许的内容：${entry.expression}`)
  }
}

const segment = (p: string): string => `encodeURIComponent(${p})`
const fragment = (p: string): string => `String(${p}).split("/").map(encodeURIComponent).join("/")`

function nextToken(tokens: readonly string[], from: number): { token: string; index: number } {
  for (let i = from + 1; i < tokens.length; i += 1) {
    const token = tokens[i] ?? ''
    if (token.trim()) return { token, index: i }
  }
  return { token: '', index: tokens.length }
}

/** 拼进路径的参数一律编码；作条件（后跟 ? 或 ||）时保持原样，p||"x" 改写为 p?编码(p):"x"。 */
function encodeParams(entry: CatalogEntry): string {
  const tokens = entry.expression.match(TOKEN) ?? []
  if (tokens.join('') !== entry.expression) {
    throw new Error(`端点 ${entry.name} 的路径表达式无法解析：${entry.expression}`)
  }
  const wrap = PATH_FRAGMENTS.has(entry.name) ? fragment : segment
  const out: string[] = []
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i] ?? ''
    const next = PARAM.test(token) ? nextToken(tokens, i) : null
    if (!next || next.token === '?') {
      out.push(token)
    } else if (next.token === '||') {
      out.push(`${token}?${wrap(token)}:`)
      i = next.index
    } else {
      out.push(wrap(token))
    }
  }
  return out.join('')
}

/** 位置参数的签名：只在三元条件或 || 中出现的参数允许为 undefined。 */
function signature(expression: string): string {
  const code = expression.replace(STRING_LITERAL, '""')
  const used = PARAMS.filter((p) => new RegExp(`\\b${p}\\b`).test(code))
  if (used.length === 0) return ''
  const arity = PARAMS.indexOf(used[used.length - 1] as (typeof PARAMS)[number]) + 1
  return PARAMS.slice(0, arity)
    .map((p) => {
      const optional = new RegExp(`\\b${p}\\s*(\\?|\\|\\|)`).test(code)
      return `${p}: PathArg${optional ? ' | undefined' : ''}`
    })
    .join(', ')
}

function render(entries: CatalogEntry[]): string {
  const lines = [
    '// 本文件由 tools/codegen/generate-endpoints.ts 生成，请勿手动修改。',
    '// 数据来源：./catalog.json（旧项目静态审计的事实数据，证据等级见 docs/internal/platform/README.md §7）。',
    "import type { Endpoint, PathArg } from './endpoint'",
    ''
  ]
  for (const e of entries) {
    assertSafe(e)
    const method = e.method === null ? 'null' : `'${e.method}'`
    lines.push(
      `/** ${e.board} · ${e.methodLabel} */`,
      `export const ${e.name} = {`,
      `  board: '${e.board}',`,
      `  name: '${e.name}',`,
      `  method: ${method},`,
      `  methodVerified: ${e.methodVerified},`,
      `  path: (${signature(e.expression)}): string => ${encodeParams(e)}`,
      '} satisfies Endpoint',
      ''
    )
  }
  lines.push(`/** 全部 ${entries.length} 个端点，按名称索引。 */`)
  lines.push('export const endpoints = {')
  for (const e of entries) lines.push(`  ${e.name},`)
  lines.push('} as const', '')
  return lines.join('\n')
}

const entries = JSON.parse(readFileSync(CATALOG, 'utf8')) as CatalogEntry[]
const output = render(entries)

if (process.argv.includes('--check')) {
  const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8') : ''
  if (current !== output) {
    console.error('endpoints.gen.ts 与 catalog.json 不一致，请运行 pnpm codegen')
    process.exit(1)
  }
  console.log(`endpoints.gen.ts 与 catalog.json 一致（${entries.length} 个端点）`)
} else {
  writeFileSync(OUTPUT, output)
  console.log(`生成 ${entries.length} 个端点 → ${OUTPUT}`)
}
