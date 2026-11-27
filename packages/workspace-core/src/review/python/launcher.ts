/** 启动脚本（随应用发布的 Python 2.7 文件）的配置与输出；规则数据全部经配置传入，输出按 unknown 收窄。 */
import { join } from 'node:path'
import { asObject, readObjects, readString, type JsonObject } from '../../manifest/json-read'
import { FORBIDDEN_NAMES, MAX_REPEATED_CHARS, PYLINT_DISABLED } from '../rules'
import { STUB_FIXES, type StubFixes } from './gaps'

export interface LauncherConfig {
  /** 结果写到这个 JSON 文件。 */
  readonly output: string
  /** 存根副本放在这里（应为新建的空目录）。 */
  readonly stubs: string
  readonly files: readonly string[]
  /** 加入导入路径的包根目录。 */
  readonly roots: readonly string[]
  readonly names: { readonly forbidden: readonly string[]; readonly repeat: number }
  /** null 时不运行 pylint。 */
  readonly pylint: { readonly disable: readonly string[]; readonly fixes: StubFixes } | null
}

export interface LauncherInput {
  /** 解开上传包的目录。 */
  readonly root: string
  /** 要检查的脚本与导入根（包内路径）。 */
  readonly scripts: readonly string[]
  readonly roots: readonly string[]
  readonly output: string
  readonly stubs: string
  readonly pylint: boolean
}

const onDisk = (root: string, path: string): string => join(root, ...path.split('/'))

export function launcherConfig(input: LauncherInput): LauncherConfig {
  return {
    output: input.output,
    stubs: input.stubs,
    files: input.scripts.map((p) => onDisk(input.root, p)),
    roots: input.roots.map((p) => onDisk(input.root, p)),
    names: { forbidden: Object.keys(FORBIDDEN_NAMES), repeat: MAX_REPEATED_CHARS + 1 },
    pylint: input.pylint ? { disable: PYLINT_DISABLED, fixes: STUB_FIXES } : null
  }
}

interface Position {
  readonly line: number
  readonly column: number
}

interface LauncherName extends Position {
  readonly name: string
  readonly reason: 'forbidden' | 'repeated'
}

interface LauncherImport extends Position {
  readonly module: string
  readonly names: readonly string[]
  readonly level: number
}

export interface LauncherFile {
  /** 读不到文件、路径无法交给 Python 2 等原因；其余字段此时为空。 */
  readonly error: string | null
  readonly syntax: (Position & { readonly message: string }) | null
  readonly names: readonly LauncherName[]
  readonly imports: readonly LauncherImport[]
}

export interface LintMessage extends Position {
  /** 在配置的 files 中的下标。 */
  readonly file: number
  readonly messageId: string
  readonly symbol: string
  readonly message: string
}

export interface LauncherOutput {
  readonly python: string | null
  readonly pylint: string | null
  readonly astroid: string | null
  /** 与配置的 files 一一对应。 */
  readonly files: readonly LauncherFile[]
  /** pylint 的运行情况：skipped 为配置不要求；failed 时 error 为原因。 */
  readonly lint: {
    readonly state: 'ran' | 'skipped' | 'failed'
    readonly error: string | null
    readonly messages: readonly LintMessage[]
  }
}

const int = (value: unknown): number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null)

const position = (o: JsonObject): Position => ({ line: int(o['line']), column: int(o['column']) })

function readFile(o: JsonObject): LauncherFile {
  const syntax = asObject(o['syntax'])
  return {
    error: text(o['error']),
    syntax: syntax ? { ...position(syntax), message: readString(syntax['message']) } : null,
    names: readObjects(o['names']).map((n) => ({
      ...position(n),
      name: readString(n['name']),
      reason: n['reason'] === 'forbidden' ? 'forbidden' : 'repeated'
    })),
    imports: readObjects(o['imports']).map((i) => ({
      ...position(i),
      module: readString(i['module']),
      names: Array.isArray(i['names'])
        ? i['names'].filter((n): n is string => typeof n === 'string')
        : [],
      level: int(i['level'])
    }))
  }
}

function readLint(o: JsonObject | null, files: number): LauncherOutput['lint'] {
  const state = o?.['state'] === 'ran' || o?.['state'] === 'failed' ? o['state'] : 'skipped'
  const messages = readObjects(o?.['messages'])
    .map((m) => ({
      ...position(m),
      file: int(m['file']),
      messageId: readString(m['messageId']),
      symbol: readString(m['symbol']),
      message: readString(m['message'])
    }))
    .filter((m) => m.file < files && m.messageId)
  return { state, error: text(o?.['error']), messages }
}

/** 文件数与配置不一致或格式不对时为 null。 */
export function readLauncherOutput(value: unknown, files: number): LauncherOutput | null {
  const root = asObject(value)
  const list = readObjects(root?.['files'])
  if (!root || list.length !== files) return null
  return {
    python: text(root['python']),
    pylint: text(root['pylint']),
    astroid: text(root['astroid']),
    files: list.map(readFile),
    lint: readLint(asObject(root['lint']), files)
  }
}
