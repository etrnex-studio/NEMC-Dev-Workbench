/** Agent 与本机 CLI 接入：检测配置与 CLI 可执行路径、写入/移除 MCP 条目、标记编辑器可用 CLI。 */
import { resolve } from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  AgentAcpMode,
  AgentCliPatch,
  AgentCliView,
  McpAgentStatus,
  McpAgentView
} from '../../../../shared/dto/mcp'
import { pathExists } from '../../../infra/fs-probe'
import type { McpCliPrefs } from '../mcp.schema'
import { AGENTS, type AgentDirs, type AgentSpec, type ServerEntry } from './agents.catalog'
import { noopCliProber, type CliProber } from './agents.cli-probe'
import { jsonStatus, jsonWith, readConfig, tomlStatus, tomlWith, writeConfig } from './agents.files'

interface CliPrefsPort {
  read(): McpCliPrefs
  update(change: (prev: McpCliPrefs) => McpCliPrefs): Promise<void>
}

export interface AgentsDeps {
  readonly dirs: AgentDirs
  /** 当前的连接信息（地址与令牌）。 */
  readonly server: () => Promise<ServerEntry>
  readonly cliPrefs?: CliPrefsPort
  readonly cliProber?: CliProber
}

interface AcpLaunchSpec {
  readonly agentId: string
  readonly name: string
  readonly acpMode: AgentAcpMode
  readonly command: string | null
  readonly args: readonly string[]
  readonly bridgePackage: string | null
}

export interface AgentsService {
  list(): Promise<readonly McpAgentView[]>
  install(id: string): Promise<Result<readonly McpAgentView[]>>
  installAndMark(id: string): Promise<Result<readonly McpAgentView[]>>
  remove(id: string): Promise<Result<readonly McpAgentView[]>>
  setCli(patch: AgentCliPatch): Promise<Result<readonly McpAgentView[]>>
  probeCli(id: string): Promise<Result<readonly McpAgentView[]>>
  resolveAcpLaunch(id: string): Promise<Result<AcpLaunchSpec>>
}

interface AgentsRuntime {
  readonly dirs: AgentDirs
  readonly server: () => Promise<ServerEntry>
  readonly cliPrefs: CliPrefsPort
  readonly prober: CliProber
  readonly versions: Map<string, string | null>
  readonly writeQueues: Map<string, Promise<unknown>>
}

const normalizePathKey = (file: string): string => {
  const abs = resolve(file)
  return process.platform === 'win32' ? abs.toLowerCase() : abs
}

function enqueueFileWrite<T>(rt: AgentsRuntime, file: string, task: () => Promise<T>): Promise<T> {
  const key = normalizePathKey(file)
  const next = (rt.writeQueues.get(key) ?? Promise.resolve()).then(task)
  const tail = next.catch(() => undefined)
  rt.writeQueues.set(key, tail)
  void tail.then(() => rt.writeQueues.get(key) === tail && rt.writeQueues.delete(key))
  return next
}

function statusOf(spec: AgentSpec, text: string, server: ServerEntry): McpAgentStatus {
  if (spec.format.kind === 'codex-toml') return tomlStatus(text, server)
  return jsonStatus(text, spec.format.key, spec.format.entry(server))
}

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

function createMemoryCliPrefs(): CliPrefsPort {
  let state: McpCliPrefs = { defaultId: null, agents: {} }
  return {
    read: () => state,
    async update(change) {
      state = change(state)
    }
  }
}

function resolveNextDefaultId(input: {
  readonly prevDefault: string | null
  readonly patch: AgentCliPatch
  readonly nextMarked: boolean
  readonly agents: McpCliPrefs['agents']
}): string | null {
  const { prevDefault, patch, nextMarked, agents } = input
  if (patch.isDefault === true) return patch.id
  let defaultId = patch.isDefault === false && prevDefault === patch.id ? null : prevDefault
  if (!nextMarked && defaultId === patch.id) {
    defaultId = Object.entries(agents).find(([, p]) => p.marked)?.[0] ?? null
  }
  return nextMarked && !defaultId ? patch.id : defaultId
}

function applyCliPatch(prev: McpCliPrefs, patch: AgentCliPatch): McpCliPrefs {
  const existing = prev.agents[patch.id] ?? { marked: false, customPath: null }
  const nextCustom =
    patch.customPath === undefined ? existing.customPath : patch.customPath?.trim() || null
  const nextMarked = patch.isDefault === true ? true : (patch.marked ?? existing.marked)
  const agents = { ...prev.agents, [patch.id]: { marked: nextMarked, customPath: nextCustom } }
  const defaultId = resolveNextDefaultId({ prevDefault: prev.defaultId, patch, nextMarked, agents })
  return { defaultId, agents }
}

async function buildCliView(spec: AgentSpec, rt: AgentsRuntime): Promise<AgentCliView | null> {
  if (!spec.cli) return null
  const extraDirs = spec.cli.extraDirs ? spec.cli.extraDirs(rt.dirs) : []
  const detectedPath = await rt.prober.locate(spec.cli.commands, extraDirs)
  const prefs = rt.cliPrefs.read()
  const pref = prefs.agents[spec.id]
  const customPath = pref?.customPath ?? null
  return {
    command: spec.cli.commands[0] ?? spec.id,
    acpMode: spec.cli.acpMode,
    bridgePackage: spec.cli.bridgePackage ?? null,
    detectedPath,
    customPath,
    resolvedPath: customPath || detectedPath,
    version: rt.versions.get(spec.id) ?? null,
    marked: Boolean(pref?.marked),
    isDefault: Boolean(pref?.marked && prefs.defaultId === spec.id)
  }
}

async function viewOfAgent(
  spec: AgentSpec,
  server: ServerEntry,
  rt: AgentsRuntime
): Promise<McpAgentView> {
  const file = spec.file(rt.dirs)
  const [text, dirDetected, cli] = await Promise.all([
    readConfig(file).catch(() => ''),
    pathExists(spec.detect(rt.dirs)),
    buildCliView(spec, rt)
  ])
  return {
    id: spec.id,
    name: spec.name,
    transport: spec.transport,
    detected: dirDetected || Boolean(cli?.resolvedPath),
    status: statusOf(spec, text, server),
    configPath: file,
    cli
  }
}

async function writeAgentEntry(
  rt: AgentsRuntime,
  id: string,
  install: boolean
): Promise<Result<AgentSpec>> {
  const spec = AGENTS.find((a) => a.id === id)
  if (!spec) return fail('invalid', `不支持的 Agent：${id}`, { code: 'unknown_agent' })
  const file = spec.file(rt.dirs)
  return enqueueFileWrite(rt, file, async () => {
    const server = await rt.server()
    const text = await readConfig(file)
    const next = nextText(spec, { file, text, server: install ? server : null })
    if (!isOk(next)) return next
    if (next.value !== null) {
      const written = await writeConfig(file, next.value)
      if (!isOk(written)) return written
    }
    return ok(spec)
  })
}

async function probeAgentSpec(rt: AgentsRuntime, spec: AgentSpec): Promise<void> {
  if (!spec.cli) return
  const extraDirs = spec.cli.extraDirs ? spec.cli.extraDirs(rt.dirs) : []
  const customPath = rt.cliPrefs.read().agents[spec.id]?.customPath ?? null
  const target = customPath || (await rt.prober.locate(spec.cli.commands, extraDirs))
  const version = target ? await rt.prober.probeVersion(target, spec.cli.versionArgs) : null
  rt.versions.set(spec.id, version)
}

interface CliAgentEntry {
  readonly spec: AgentSpec
  readonly cli: NonNullable<AgentSpec['cli']>
}

function requireCliSpec(id: string): Result<CliAgentEntry> {
  const spec = AGENTS.find((a) => a.id === id)
  if (!spec) return fail('invalid', `不支持的 Agent：${id}`, { code: 'unknown_agent' })
  if (!spec.cli) {
    return fail('invalid', `${spec.name} 不支持本机 CLI 对话接入`, {
      code: 'agent_cli_unsupported'
    })
  }
  return ok({ spec, cli: spec.cli })
}

async function resolveLaunchForSpec(
  rt: AgentsRuntime,
  entry: CliAgentEntry
): Promise<AcpLaunchSpec> {
  const { spec, cli } = entry
  const extraDirs = cli.extraDirs ? cli.extraDirs(rt.dirs) : []
  const customPath = rt.cliPrefs.read().agents[spec.id]?.customPath ?? null
  if (cli.acpMode === 'bridge') {
    const customBridge = customPath && /acp/i.test(customPath) ? customPath : null
    const localBridge =
      customBridge ??
      (cli.bridgeCommands ? await rt.prober.locate(cli.bridgeCommands, extraDirs) : null)
    return {
      agentId: spec.id,
      name: spec.name,
      acpMode: cli.acpMode,
      command: localBridge,
      args: cli.acpArgs,
      bridgePackage: cli.bridgePackage ?? null
    }
  }
  const detected = customPath || (await rt.prober.locate(cli.commands, extraDirs))
  return {
    agentId: spec.id,
    name: spec.name,
    acpMode: cli.acpMode,
    command: detected,
    args: cli.acpArgs,
    bridgePackage: null
  }
}

export function createAgentsService(deps: AgentsDeps): AgentsService {
  const rt: AgentsRuntime = {
    dirs: deps.dirs,
    server: deps.server,
    cliPrefs: deps.cliPrefs ?? createMemoryCliPrefs(),
    prober: deps.cliProber ?? noopCliProber,
    versions: new Map(),
    writeQueues: new Map()
  }
  const list = async (): Promise<readonly McpAgentView[]> => {
    const server = await rt.server()
    return Promise.all(AGENTS.map((spec) => viewOfAgent(spec, server, rt)))
  }
  return {
    list,
    async install(id) {
      const res = await writeAgentEntry(rt, id, true)
      return isOk(res) ? ok(await list()) : res
    },
    async installAndMark(id) {
      const res = await writeAgentEntry(rt, id, true)
      if (!isOk(res)) return res
      if (res.value.cli) {
        await rt.cliPrefs.update((prev) => applyCliPatch(prev, { id, marked: true }))
        await probeAgentSpec(rt, res.value)
      }
      return ok(await list())
    },
    async remove(id) {
      const res = await writeAgentEntry(rt, id, false)
      return isOk(res) ? ok(await list()) : res
    },
    async setCli(patch) {
      const entry = requireCliSpec(patch.id)
      if (!isOk(entry)) return entry
      await rt.cliPrefs.update((prev) => applyCliPatch(prev, patch))
      if (patch.customPath !== undefined) rt.versions.delete(entry.value.spec.id)
      return ok(await list())
    },
    async probeCli(id) {
      const entry = requireCliSpec(id)
      if (!isOk(entry)) return entry
      await probeAgentSpec(rt, entry.value.spec)
      return ok(await list())
    },
    async resolveAcpLaunch(id) {
      const entry = requireCliSpec(id)
      if (!isOk(entry)) return entry
      return ok(await resolveLaunchForSpec(rt, entry.value))
    }
  }
}
