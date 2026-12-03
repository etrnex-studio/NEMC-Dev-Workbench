/**
 * Agent 配置文件里本服务的条目：读状态、写入与移除，其余内容原样保留。
 * JSON 含注释时只读不改（改写会丢掉注释）；Codex 的 TOML 只增删本服务的表，其他行不动。
 */
import { readFile } from 'node:fs/promises'
import { fail, ok, type Result } from '@workbench/shared'
import { parseJsonc } from '@workbench/workspace-core'
import type { McpAgentStatus } from '../../../../shared/dto/mcp'
import { writeAtomically } from '../../../infra/json-store'
import { SERVER_NAME, type ServerEntry } from './agents.catalog'

type JsonObject = Record<string, unknown>

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** 文件内容；不存在时为空字符串。 */
export async function readConfig(file: string): Promise<string> {
  return readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return ''
    throw error
  })
}

export async function writeConfig(file: string, text: string): Promise<Result<null>> {
  try {
    await writeAtomically(file, text, { mode: 0o600 })
    return ok(null)
  } catch (error) {
    const reason = (error as NodeJS.ErrnoException).code ?? String(error)
    return fail('internal', `无法写入 ${file}：${reason}`, {
      code: 'agent_config_write_failed',
      params: { file }
    })
  }
}

/** 条目与期望的写法逐字段相同（多出的字段不影响）。 */
const sameEntry = (actual: unknown, expected: JsonObject): boolean =>
  isObject(actual) &&
  Object.entries(expected).every(([k, v]) => JSON.stringify(actual[k]) === JSON.stringify(v))

export function jsonStatus(text: string, key: string, expected: JsonObject): McpAgentStatus {
  const root = text.trim() ? parseJsonc(text) : {}
  const servers = isObject(root) ? root[key] : undefined
  const entry = isObject(servers) ? servers[SERVER_NAME] : undefined
  if (entry === undefined) return 'absent'
  return sameEntry(entry, expected) ? 'installed' : 'outdated'
}

function parseStrict(text: string, file: string): Result<JsonObject> {
  if (!text.trim()) return ok({})
  try {
    const value: unknown = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
    if (isObject(value)) return ok(value)
  } catch {
    if (parseJsonc(text) !== null) {
      return fail('invalid', `${file} 含有注释，自动写入会丢掉它们`, {
        code: 'agent_config_comments',
        params: { file }
      })
    }
  }
  return fail('invalid', `${file} 不是有效的 JSON 对象`, {
    code: 'agent_config_invalid',
    params: { file }
  })
}

/** 写入或移除（entry 为 null）本服务的条目，返回新的文件内容；没有变化时为 null。 */
export function jsonWith(
  text: string,
  file: string,
  change: { key: string; entry: JsonObject | null }
): Result<string | null> {
  const root = parseStrict(text, file)
  if (root.kind !== 'ok') return root
  const current = root.value[change.key]
  const servers: JsonObject = isObject(current) ? { ...current } : {}
  if (change.entry === null) {
    if (!(SERVER_NAME in servers)) return ok(null)
    delete servers[SERVER_NAME]
  } else {
    servers[SERVER_NAME] = change.entry
  }
  return ok(`${JSON.stringify({ ...root.value, [change.key]: servers }, null, 2)}\n`)
}

const TOML_KEY = `(?:[A-Za-z0-9_-]+|"[^"\\r\\n]*"|'[^'\\r\\n]*')`
const TABLE = new RegExp(
  `^\\s*\\[\\s*mcp_servers\\s*\\.\\s*(?:"${SERVER_NAME}"|'${SERVER_NAME}'|${SERVER_NAME})\\s*(?:\\.\\s*${TOML_KEY}\\s*)*\\]\\s*(?:#.*)?$`
)
const ANY_TABLE = new RegExp(
  `^\\s*(?:\\[\\s*${TOML_KEY}(?:\\s*\\.\\s*${TOML_KEY})*\\s*\\]|\\[\\[\\s*${TOML_KEY}(?:\\s*\\.\\s*${TOML_KEY})*\\s*\\]\\])\\s*(?:#.*)?$`
)

/** 把文本分成本服务的表（含它的子表）与其余的行。 */
function splitToml(text: string): { rest: string[]; ours: string[]; eol: string } {
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const rest: string[] = []
  const ours: string[] = []
  let inside = false
  for (const line of text.split(/\r?\n/)) {
    if (ANY_TABLE.test(line)) inside = TABLE.test(line)
    ;(inside ? ours : rest).push(line)
  }
  return { rest, ours, eol }
}

const codexTable = (s: ServerEntry): string[] => [
  `[mcp_servers.${SERVER_NAME}]`,
  `url = "${s.url}"`,
  `http_headers = { Authorization = "Bearer ${s.token}" }`
]

export function tomlStatus(text: string, expected: ServerEntry): McpAgentStatus {
  const { ours } = splitToml(text)
  if (ours.length === 0) return 'absent'
  const block = ours.join('\n')
  const url = /^\s*url\s*=\s*"([^"]*)"/m.exec(block)?.[1]
  const token = /Bearer ([A-Za-z0-9_-]+)/.exec(block)?.[1]
  return url === expected.url && token === expected.token ? 'installed' : 'outdated'
}

/** 写入或移除（server 为 null）本服务的表；写入时放在文件末尾。没有变化时为 null。 */
export function tomlWith(text: string, server: ServerEntry | null): string | null {
  const { rest, ours, eol } = splitToml(text)
  if (server === null && ours.length === 0) return null
  while (rest.length > 0 && rest[rest.length - 1]?.trim() === '') rest.pop()
  const table = server ? codexTable(server) : []
  const lines = rest.length > 0 && table.length > 0 ? [...rest, '', ...table] : [...rest, ...table]
  return lines.length > 0 ? `${lines.join(eol)}${eol}` : ''
}
