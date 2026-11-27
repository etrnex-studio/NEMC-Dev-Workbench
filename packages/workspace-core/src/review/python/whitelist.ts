/**
 * Python 模块白名单：所有者的白名单导入测试逐行导入的 456 项（游戏内都能导入），与官方白名单页面一致。
 * 开发者自定义的模块不查：相对导入、Python 2 的隐式相对导入、从包根目录能解析的绝对导入。
 */
import { joinPath, parentOf } from '../layout'
import WHITELIST from './whitelist.json'

const ENTRIES: ReadonlySet<string> = new Set(WHITELIST)

/** 表中各项的上级包（如 mod.client），导入它们也算在表里。 */
const PREFIXES: ReadonlySet<string> = new Set(
  WHITELIST.flatMap((name) => {
    const parts = name.split('.')
    return parts.slice(1).map((_, i) => parts.slice(0, i + 1).join('.'))
  })
)

export const WHITELIST_SIZE = ENTRIES.size

/** 模块 M 在表里或是表中某项的上级包，或 from M import n 时 M.n 在表里。 */
export function whitelisted(module: string, names: readonly string[] = []): boolean {
  if (ENTRIES.has(module) || PREFIXES.has(module)) return true
  return names.length > 0 && names.every((n) => ENTRIES.has(`${module}.${n}`))
}

/** 一次导入：模块名、from 导入的名字与相对层级（0 为绝对导入）。 */
export interface ImportRef {
  readonly module: string
  readonly names: readonly string[]
  readonly level: number
}

/** 包内的文件与包根目录，用来判断自定义模块。 */
export interface ScriptScope {
  readonly files: ReadonlySet<string>
  /** 导入根：各包目录；包目录本身是 Python 包时还有它的上级目录。 */
  readonly roots: readonly string[]
}

/** 从 dir 起能找到模块的第一段（.py 或带 __init__.py 的包）。 */
function resolvesFrom(scope: ScriptScope, dir: string, module: string): boolean {
  const first = module.split('.')[0] ?? ''
  if (!first) return false
  const base = joinPath(dir, first)
  return scope.files.has(`${base}.py`) || scope.files.has(`${base}/__init__.py`)
}

/** 开发者自定义的模块：相对导入、与导入它的文件同目录、或从任一导入根能解析。 */
export function isCustomModule(scope: ScriptScope, file: string, ref: ImportRef): boolean {
  if (ref.level > 0) return true
  if (resolvesFrom(scope, parentOf(file), ref.module)) return true
  return scope.roots.some((root) => resolvesFrom(scope, root, ref.module))
}

/** 包目录与 Python 包形式的包目录的上级目录。 */
export function importRoots(files: ReadonlySet<string>, packs: readonly string[]): string[] {
  const roots = new Set<string>()
  for (const pack of packs) {
    roots.add(pack)
    if (files.has(`${pack}/__init__.py`)) roots.add(parentOf(pack))
  }
  return [...roots]
}
