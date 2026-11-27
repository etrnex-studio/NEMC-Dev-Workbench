/**
 * 端点覆盖统计：nemc-api 各领域服务实际调用了 catalog.json 中的哪些端点，生成 packages/nemc-api/endpoint-coverage.md。
 * 用法：node tools/codegen/endpoint-coverage.ts [--check]
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

interface CatalogEntry {
  board: string
  name: string
  method: string | null
  expression: string
}

const ROOT = resolve(import.meta.dirname, '../..')
const CATALOG = resolve(ROOT, 'packages/nemc-api/src/endpoints/catalog.json')
const DOMAINS = resolve(ROOT, 'packages/nemc-api/src/domains')
const OUTPUT = resolve(ROOT, 'packages/nemc-api/endpoint-coverage.md')
const IMPORT = /import\s*\{([^}]*)\}\s*from\s*'[./]*\/endpoints\/endpoints\.gen'/g

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return e.name === '__fixtures__' ? [] : sourceFiles(path)
    // 测试与演示数据也导入端点，但不代表业务已经调用
    return /\.ts$/.test(e.name) && !/\.(test|demo)\.ts$/.test(e.name) ? [path] : []
  })
}

const importedNames = (list: string): string[] =>
  list
    .split(',')
    .map((s) => s.trim().split(/\s+as\s+/)[0] ?? '')
    .filter(Boolean)

/** 领域服务以具名导入的方式使用端点，导入了就算覆盖。 */
function usedEndpoints(): Map<string, string> {
  const used = new Map<string, string>()
  for (const file of sourceFiles(DOMAINS)) {
    const domain = file.slice(DOMAINS.length + 1).split(/[/\\]/)[0] ?? ''
    for (const match of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      for (const name of importedNames(match[1] ?? '')) used.set(name, domain)
    }
  }
  return used
}

function render(catalog: CatalogEntry[], used: Map<string, string>): string {
  const boards = [...new Set(catalog.map((e) => e.board))].sort()
  const covered = catalog.filter((e) => used.has(e.name)).length
  const lines = [
    '# 端点覆盖',
    '',
    '> 生成文件，不要手改：`pnpm coverage:endpoints`。统计口径：nemc-api 领域服务中具名导入的端点。',
    '',
    `合计：${covered} / ${catalog.length}`,
    '',
    '| 板块 | 已覆盖 | 总数 |',
    '| ---- | ------ | ---- |',
    ...boards.map((b) => {
      const all = catalog.filter((e) => e.board === b)
      return `| ${b} | ${all.filter((e) => used.has(e.name)).length} | ${all.length} |`
    })
  ]
  for (const board of boards) {
    lines.push('', `## ${board}`, '', '| 端点 | 方法 | 领域 |', '| ---- | ---- | ---- |')
    for (const e of catalog.filter((x) => x.board === board)) {
      lines.push(`| \`${e.name}\` | ${e.method ?? '?'} | ${used.get(e.name) ?? '—'} |`)
    }
  }
  return `${lines.join('\n')}\n`
}

const catalog = JSON.parse(readFileSync(CATALOG, 'utf8')) as CatalogEntry[]
const used = usedEndpoints()
const unknown = [...used.keys()].filter((name) => !catalog.some((e) => e.name === name))
if (unknown.length) throw new Error(`导入了目录中不存在的端点：${unknown.join(', ')}`)
const output = render(catalog, used)

if (process.argv.includes('--check')) {
  let current = ''
  try {
    current = readFileSync(OUTPUT, 'utf8')
  } catch {
    // 文件不存在时按不一致处理
  }
  if (current !== output) {
    console.error('packages/nemc-api/endpoint-coverage.md 已过期，请运行 pnpm coverage:endpoints')
    process.exit(1)
  }
  console.log(`端点覆盖统计已是最新（${used.size} / ${catalog.length}）`)
} else {
  writeFileSync(OUTPUT, output)
  console.log(`已写入端点覆盖统计（${used.size} / ${catalog.length}）`)
}
