/**
 * 一次性脚本：从旧项目的 Go 端点目录导入事实数据到 catalog.json，不访问网络。
 * 用法：node tools/codegen/import-legacy-catalog.ts <catalog_gen.go 路径>
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

interface CatalogEntry {
  board: string
  name: string
  /** 规范化后的 HTTP 方法；无法确定时为 null。 */
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | null
  /** true 表示由调用形状确认；false 表示按函数名推断或无法确定。 */
  methodVerified: boolean
  /** 旧目录中的原始方法标记，便于追溯。 */
  methodLabel: string
  expression: string
}

const source = process.argv[2]
if (!source) {
  console.error('用法：node tools/codegen/import-legacy-catalog.ts <catalog_gen.go 路径>')
  process.exit(1)
}

const LINE = /\{Board: "([^"]+)", Name: "([^"]+)", Method: "([^"]+)", Expression: `([^`]*)`\}/

function normalizeMethod(label: string): Pick<CatalogEntry, 'method' | 'methodVerified'> {
  const base = label.replace(/（.*?）/g, '')
  const verified = !base.includes('*') && !base.includes('?') && !base.includes('/')
  const match = /^(GET|POST|PUT|DELETE)\*?$/.exec(base)
  return {
    method: match ? (match[1] as CatalogEntry['method']) : null,
    methodVerified: Boolean(match) && verified
  }
}

const entries: CatalogEntry[] = []
for (const line of readFileSync(source, 'utf8').split('\n')) {
  const m = LINE.exec(line)
  if (!m) continue
  const [, board = '', name = '', methodLabel = '', expression = ''] = m
  entries.push({ board, name, ...normalizeMethod(methodLabel), methodLabel, expression })
}

entries.sort((a, b) => a.board.localeCompare(b.board) || a.name.localeCompare(b.name))
const target = resolve(import.meta.dirname, '../../packages/nemc-api/src/endpoints/catalog.json')
writeFileSync(target, `${JSON.stringify(entries, null, 2)}\n`)
console.log(`导入 ${entries.length} 个端点 → ${target}`)
