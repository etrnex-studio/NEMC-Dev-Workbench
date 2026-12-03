/** ACP 客户端会话封装：基于官方 @agentclientprotocol/sdk，支持 session/new 与 session/load、动态配置项、单监听器退出通知与断线检测。 */
import {
  client,
  PROTOCOL_VERSION,
  type ClientConnection,
  type McpServer,
  type RequestPermissionRequest,
  type RequestPermissionResponse
} from '@agentclientprotocol/sdk'
import { redactText } from '@workbench/shared'
import type {
  AgentChatConfigOption,
  AgentChatDomain,
  AgentChatPermissionPolicy,
  AgentChatSlashCommand,
  AgentChatStreamEvent
} from '../../../shared/dto/agent-chat'
import type { AcpProcessHandle } from '../../infra/acp-process'
import {
  dispatchSessionUpdate,
  normalizeConfigOptions,
  type TextRedactor
} from './agent-chat.protocol'

const INIT_TIMEOUT_MS = 25_000
const SESSION_TIMEOUT_MS = 30_000

export async function withTimeout<T>(
  promise: Promise<T>,
  opts: {
    readonly ms: number
    readonly message: string
    readonly exited?: Promise<number | null>
  }
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null
  let settled = false
  void promise.catch(() => undefined)
  const guard = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      if (!settled) reject(new Error(opts.message))
    }, opts.ms)
    if (opts.exited) {
      void opts.exited.then((code) => {
        if (!settled) reject(new Error(`CLI 进程在握手完成前已退出（code=${code ?? 'unknown'}）`))
      })
    }
  })
  try {
    return await Promise.race([promise, guard])
  } finally {
    settled = true
    if (timer) clearTimeout(timer)
  }
}

export interface AcpLiveSession {
  readonly chatId: string
  readonly agentId: string
  readonly agentName: string
  readonly domain: AgentChatDomain
  readonly cwd: string
  sessionId: string
  resumed: boolean
  /** 远端会话是否已有真实历史（来自 session/load 真实回放或本进程已发送过回合）。 */
  hasRemoteHistory: boolean
  readonly supportsImage: boolean
  readonly supportsLoadSession: boolean
  readonly process: AcpProcessHandle
  readonly connection: ClientConnection
  configOptions: readonly AgentChatConfigOption[]
  commands: readonly AgentChatSlashCommand[]
  permissionPolicy: AgentChatPermissionPolicy
  activeTurnId: string | null
  lastActivityAt: number
  abortTurn: ((reason: string) => void) | null
  readonly onExit: (cb: (code: number | null) => void) => () => void
  readonly setReplaying: (v: boolean) => void
  readonly getReplayedCount: () => number
  alive: boolean
  busy: boolean
  close(): void
}

interface OpenAcpInput {
  readonly chatId: string
  readonly agentId: string
  readonly domain: AgentChatDomain
  readonly cwd: string
  readonly appVersion: string
  readonly resumeSessionId?: string | null
  readonly permissionPolicy: AgentChatPermissionPolicy
  readonly process: AcpProcessHandle
  readonly mcp: { readonly running: boolean; readonly url: string; readonly token: string }
  readonly emit: (event: AgentChatStreamEvent) => void
  readonly redact?: TextRedactor
  readonly onPermission: (
    req: RequestPermissionRequest,
    policy: AgentChatPermissionPolicy
  ) => Promise<RequestPermissionResponse>
  readonly onDisconnect?: (reason: string) => void
}

export function buildMcpList(mcp: OpenAcpInput['mcp']): McpServer[] {
  if (!mcp.running || !mcp.token) return []
  return [
    {
      type: 'http',
      name: 'nemc-workbench',
      url: mcp.url,
      headers: [{ name: 'Authorization', value: `Bearer ${mcp.token}` }]
    }
  ]
}

const HISTORY_REPLAY_UPDATES = new Set([
  'user_message_chunk',
  'agent_message_chunk',
  'agent_thought_chunk',
  'tool_call',
  'tool_call_update',
  'plan'
])

export async function createOrLoadSession(
  connection: ClientConnection,
  opts: {
    readonly cwd: string
    readonly mcpServers: McpServer[]
    readonly resumeSessionId?: string | null
    readonly supportsLoadSession: boolean
    readonly setReplaying: (v: boolean) => void
    readonly getReplayedCount: () => number
  }
): Promise<{ readonly sessionId: string; readonly resumed: boolean; readonly raw: unknown }> {
  if (opts.supportsLoadSession && opts.resumeSessionId) {
    opts.setReplaying(true)
    try {
      const loaded = await connection.agent.request('session/load', {
        sessionId: opts.resumeSessionId,
        cwd: opts.cwd,
        mcpServers: opts.mcpServers
      })
      return { sessionId: opts.resumeSessionId, resumed: opts.getReplayedCount() > 0, raw: loaded }
    } catch {
      // 远端会话不存在或过期时平滑降级为新建会话
    } finally {
      opts.setReplaying(false)
    }
  }
  try {
    const created = await connection.agent.request('session/new', {
      cwd: opts.cwd,
      mcpServers: opts.mcpServers
    })
    return { sessionId: created.sessionId, resumed: false, raw: created }
  } catch {
    if (opts.mcpServers.length === 0) throw new Error('创建 ACP 会话失败')
    const created = await connection.agent.request('session/new', {
      cwd: opts.cwd,
      mcpServers: []
    })
    return { sessionId: created.sessionId, resumed: false, raw: created }
  }
}

function createExitTracker() {
  let exitedState: { readonly code: number | null } | null = null
  const listeners = new Set<(code: number | null) => void>()
  return {
    onExit(cb: (code: number | null) => void): () => void {
      if (exitedState) {
        const code = exitedState.code
        queueMicrotask(() => cb(code))
        return () => undefined
      }
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
    notify(code: number | null): void {
      exitedState = { code }
      for (const cb of [...listeners]) cb(code)
      listeners.clear()
    }
  }
}

function attachProcessExit(opts: {
  readonly live: AcpLiveSession
  readonly input: OpenAcpInput
  readonly notifyExit: (code: number | null) => void
  readonly isClosedByClient: () => boolean
  readonly redact: TextRedactor
}): void {
  void opts.input.process.exited.then((code) => {
    opts.live.alive = false
    opts.notifyExit(code)
    if (opts.isClosedByClient()) return
    const stderr = opts.redact(opts.input.process.recentStderr().trim())
    const suffix = stderr ? `：${stderr}` : ''
    opts.input.onDisconnect?.(`CLI 进程已退出（code=${code ?? 'unknown'}）${suffix}`)
  })
}

interface BuildLiveSessionInput {
  readonly input: OpenAcpInput
  readonly agentName: string
  readonly supportsImage: boolean
  readonly supportsLoadSession: boolean
  readonly created: { readonly sessionId: string; readonly resumed: boolean; readonly raw: unknown }
  readonly connection: ClientConnection
  readonly initialCommands: readonly AgentChatSlashCommand[]
  readonly setReplaying: (v: boolean) => void
  readonly getReplayedCount: () => number
}

function buildLiveSession(opts: BuildLiveSessionInput): AcpLiveSession {
  let closedByClient = false
  const exits = createExitTracker()
  const { input, created } = opts
  const live: AcpLiveSession = {
    chatId: input.chatId,
    agentId: input.agentId,
    agentName: opts.agentName,
    domain: input.domain,
    cwd: input.cwd,
    sessionId: created.sessionId,
    resumed: created.resumed,
    hasRemoteHistory: created.resumed,
    supportsImage: opts.supportsImage,
    supportsLoadSession: opts.supportsLoadSession,
    process: input.process,
    connection: opts.connection,
    configOptions: normalizeConfigOptions(created.raw),
    commands: opts.initialCommands,
    permissionPolicy: input.permissionPolicy,
    activeTurnId: null,
    lastActivityAt: Date.now(),
    abortTurn: null,
    onExit: exits.onExit,
    setReplaying: opts.setReplaying,
    getReplayedCount: opts.getReplayedCount,
    alive: true,
    busy: false,
    close() {
      closedByClient = true
      live.alive = false
      const abort = live.abortTurn
      live.abortTurn = null
      abort?.('cancelled')
      opts.connection.close()
      input.process.kill()
    }
  }
  attachProcessExit({
    live,
    input,
    notifyExit: exits.notify,
    isClosedByClient: () => closedByClient,
    redact: input.redact ?? redactText
  })
  return live
}

export function emitInitialSessionState(emit: OpenAcpInput['emit'], live: AcpLiveSession): void {
  emit({ type: 'session_info', chatId: live.chatId, acpSessionId: live.sessionId })
  if (live.configOptions.length > 0) {
    emit({ type: 'config_options', chatId: live.chatId, configOptions: live.configOptions })
  }
}

function buildClientHandlers(opts: {
  readonly input: OpenAcpInput
  readonly getLive: () => AcpLiveSession | null
  readonly isReplaying: () => boolean
  readonly onHistoryReplay: () => void
  readonly onInitialCommands: (cmds: readonly AgentChatSlashCommand[]) => void
}) {
  return client({ name: 'nemc-workbench' })
    .onNotification('session/update', ({ params }) => {
      const live = opts.getLive()
      if (live) live.lastActivityAt = Date.now()
      if (opts.isReplaying() && HISTORY_REPLAY_UPDATES.has(params.update.sessionUpdate)) {
        opts.onHistoryReplay()
      }
      dispatchSessionUpdate(params.update, {
        chatId: opts.input.chatId,
        getTurnId: () => opts.getLive()?.activeTurnId ?? null,
        isReplaying: opts.isReplaying,
        setCommands: (cmds) => {
          const cur = opts.getLive()
          if (cur) cur.commands = cmds
          else opts.onInitialCommands(cmds)
        },
        getConfigOptions: () => opts.getLive()?.configOptions ?? [],
        setConfigOptions: (next) => {
          const cur = opts.getLive()
          if (cur) cur.configOptions = next
        },
        redact: opts.input.redact,
        emit: opts.input.emit
      })
    })
    .onRequest('session/request_permission', async ({ params }) => {
      const cur = opts.getLive()
      if (cur) cur.lastActivityAt = Date.now()
      const res = await opts.input.onPermission(
        params,
        cur?.permissionPolicy ?? opts.input.permissionPolicy
      )
      if (cur) cur.lastActivityAt = Date.now()
      return res
    })
}

async function handshakeAcpSession(
  connection: ClientConnection,
  input: OpenAcpInput,
  replay: {
    readonly setReplaying: (v: boolean) => void
    readonly getReplayedCount: () => number
  }
) {
  const initRes = await withTimeout(
    connection.agent.request('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      clientInfo: { name: 'nemc-workbench', version: input.appVersion },
      clientCapabilities: {}
    }),
    {
      ms: INIT_TIMEOUT_MS,
      message: 'CLI 初始化超时，请检查本机环境或重试连接',
      exited: input.process.exited
    }
  )
  const caps = initRes.agentCapabilities as Record<string, unknown> | undefined
  const supportsLoadSession = Boolean(caps?.['loadSession'] || caps?.['load_session'])
  const created = await withTimeout(
    createOrLoadSession(connection, {
      cwd: input.cwd,
      mcpServers: buildMcpList(input.mcp),
      resumeSessionId: input.resumeSessionId,
      supportsLoadSession,
      setReplaying: replay.setReplaying,
      getReplayedCount: replay.getReplayedCount
    }),
    {
      ms: SESSION_TIMEOUT_MS,
      message: '创建或恢复 ACP 会话超时',
      exited: input.process.exited
    }
  )
  return { initRes, supportsLoadSession, created }
}

export async function openAcpSession(input: OpenAcpInput): Promise<AcpLiveSession> {
  let live: AcpLiveSession | null = null
  let replaying = false
  let replayedHistoryCount = 0
  let initialCommands: readonly AgentChatSlashCommand[] = []
  const setReplaying = (v: boolean) => {
    replaying = v
    if (v) replayedHistoryCount = 0
  }
  const getReplayedCount = () => replayedHistoryCount
  const app = buildClientHandlers({
    input,
    getLive: () => live,
    isReplaying: () => replaying,
    onHistoryReplay: () => {
      replayedHistoryCount++
    },
    onInitialCommands: (cmds) => {
      initialCommands = cmds
    }
  })
  const connection = app.connect(input.process.stream)
  try {
    const { initRes, supportsLoadSession, created } = await handshakeAcpSession(connection, input, {
      setReplaying,
      getReplayedCount
    })
    live = buildLiveSession({
      input,
      agentName: initRes.agentInfo?.name ?? input.agentId,
      supportsImage: Boolean(initRes.agentCapabilities?.promptCapabilities?.image),
      supportsLoadSession,
      created,
      connection,
      initialCommands,
      setReplaying,
      getReplayedCount
    })
    emitInitialSessionState(input.emit, live)
    return live
  } catch (err) {
    connection.close()
    throw err
  }
}
