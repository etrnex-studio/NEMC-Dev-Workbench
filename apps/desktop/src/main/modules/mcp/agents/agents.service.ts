/** 一键写入 Agent 配置：列出各 Agent 是否装在这台电脑上、是否已写入当前的地址与令牌，写入或移除条目。 */
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { McpAgentStatus, McpAgentView } from '../../../../shared/dto/mcp'
import { pathExists } from '../../../infra/fs-probe'
import { AGENTS, type AgentDirs, type AgentSpec, type ServerEntry } from './agents.catalog'
import { jsonStatus, jsonWith, readConfig, tomlStatus, tomlWith, writeConfig } from './agents.files'

export interface AgentsDeps {
  readonly dirs: AgentDirs
  /** 当前的连接信息（地址与令牌）。 */
  readonly server: () => Promise<ServerEntry>
}

export interface AgentsService {
  list(): Promise<readonly McpAgentView[]>
  install(id: string): Promise<Result<readonly McpAgentView[]>>
  remove(id: string): Promise<Result<readonly McpAgentView[]>>
}

function statusOf(spec: AgentSpec, text: string, server: ServerEntry): McpAgentStatus {
  if (spec.format.kind === 'codex-toml') return tomlStatus(text, server)
  return jsonStatus(text, spec.format.key, spec.format.entry(server))
}

/** 新的文件内容；server 为 null 时移除。没有变化时为 null。 */
function nextText(
  spec: AgentSpec,
  current: { file: string; text: string; server: ServerEntry | null }
): Result<string | null> {
  const { file, text, server } = current
  if (spec.format.kind === 'codex-toml') return ok(tomlWith(text, server))
  return jsonWith(text, file, {
    key: spec.format.key,
    entry: server ? spec.format.entry(server) : null
  })
}

export function createAgentsService(deps: AgentsDeps): AgentsService {
  async function viewOf(spec: AgentSpec, server: ServerEntry): Promise<McpAgentView> {
    const file = spec.file(deps.dirs)
    const text = await readConfig(file).catch(() => '')
    return {
      id: spec.id,
      name: spec.name,
      transport: spec.transport,
      detected: await pathExists(spec.detect(deps.dirs)),
      status: statusOf(spec, text, server),
      configPath: file
    }
  }

  async function list(): Promise<readonly McpAgentView[]> {
    const server = await deps.server()
    return Promise.all(AGENTS.map((spec) => viewOf(spec, server)))
  }

  async function change(id: string, install: boolean): Promise<Result<readonly McpAgentView[]>> {
    const spec = AGENTS.find((a) => a.id === id)
    if (!spec) return fail('invalid', `不支持的 Agent：${id}`, { code: 'unknown_agent' })
    const server = await deps.server()
    const file = spec.file(deps.dirs)
    const text = await readConfig(file)
    const next = nextText(spec, { file, text, server: install ? server : null })
    if (!isOk(next)) return next
    if (next.value !== null) {
      const written = await writeConfig(file, next.value)
      if (!isOk(written)) return written
    }
    return ok(await list())
  }

  return { list, install: (id) => change(id, true), remove: (id) => change(id, false) }
}
