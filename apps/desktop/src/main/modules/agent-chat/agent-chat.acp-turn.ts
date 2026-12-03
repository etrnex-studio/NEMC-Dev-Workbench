/** ACP 单回合执行（含空闲看门狗、单次退出订阅与无未处理拒绝保护）、配置项切换与取消通知。 */
import type { ContentBlock } from '@agentclientprotocol/sdk'
import { redactText } from '@workbench/shared'
import type {
  AgentChatConfigOption,
  AgentChatImageAttachment,
  AgentChatStreamEvent
} from '../../../shared/dto/agent-chat'
import {
  buildMcpList,
  createOrLoadSession,
  emitInitialSessionState,
  withTimeout,
  type AcpLiveSession
} from './agent-chat.acp'
import { applyModeUpdate, normalizeConfigOptions, type TextRedactor } from './agent-chat.protocol'

const TURN_IDLE_TIMEOUT_MS = 300_000
const WATCHDOG_TICK_MS = 15_000

function buildPromptBlocks(
  text: string,
  images: readonly AgentChatImageAttachment[] | undefined,
  supportsImage: boolean
): ContentBlock[] {
  if (!images || images.length === 0) return [{ type: 'text', text }]
  const notes = images
    .map((img, i) => {
      const hits = img.hitNodes?.length ? `，命中控件：${img.hitNodes.join(', ')}` : ''
      return `[附图 #${i + 1}: ${img.label} (${img.width}×${img.height})${hits}]`
    })
    .join('\n')
  const fullText = `${notes}\n\n${text}`
  if (!supportsImage) return [{ type: 'text', text: fullText }]
  return [
    { type: 'text', text: fullText },
    ...images.map<ContentBlock>((img) => ({
      type: 'image',
      mimeType: img.mimeType,
      data: img.base64
    }))
  ]
}

function createTurnInterruptGuard(
  live: AcpLiveSession,
  opts: { readonly isWaitingPermission?: () => boolean; readonly redact: TextRedactor }
) {
  let watchdog: ReturnType<typeof setInterval> | null = null
  let rejectTurn: ((err: Error) => void) | null = null
  const unsubExit = live.onExit((code) => {
    live.alive = false
    const stderr = opts.redact(live.process.recentStderr().trim())
    const msg = stderr
      ? `CLI 连接中断（code=${code ?? 'unknown'}）：${stderr}`
      : 'CLI 连接意外断开，请重试'
    rejectTurn?.(new Error(msg))
  })
  const promise = new Promise<string>((resolve, reject) => {
    rejectTurn = reject
    live.abortTurn = (reason: string) => {
      if (reason === 'cancelled') resolve('cancelled')
      else reject(new Error(reason))
    }
    watchdog = setInterval(() => {
      if (opts.isWaitingPermission?.()) {
        live.lastActivityAt = Date.now()
        return
      }
      if (Date.now() - live.lastActivityAt >= TURN_IDLE_TIMEOUT_MS) {
        reject(new Error('CLI 长时间无响应，已自动中止当前回合，请重试或切换会话'))
      }
    }, WATCHDOG_TICK_MS)
  })
  const cleanup = () => {
    if (watchdog) clearInterval(watchdog)
    unsubExit()
    rejectTurn = null
  }
  return { promise, cleanup }
}

export async function runAcpTurn(
  live: AcpLiveSession,
  input: {
    readonly turnId: string
    readonly prompt: string
    readonly images?: readonly AgentChatImageAttachment[]
    readonly isWaitingPermission?: () => boolean
    readonly redact?: TextRedactor
  }
): Promise<string> {
  if (!live.alive || live.connection.signal.aborted) {
    throw new Error('CLI 连接已断开，请重试以自动重连')
  }
  live.activeTurnId = input.turnId
  live.lastActivityAt = Date.now()
  const promptDone = live.connection.agent
    .request('session/prompt', {
      sessionId: live.sessionId,
      prompt: buildPromptBlocks(input.prompt, input.images, live.supportsImage)
    })
    .then((r) => String(r.stopReason))
  // 防止竞态被外部中止后，远端晚到的拒绝触发 UnhandledPromiseRejection
  void promptDone.catch(() => undefined)
  const guard = createTurnInterruptGuard(live, {
    isWaitingPermission: input.isWaitingPermission,
    redact: input.redact ?? redactText
  })
  try {
    return await Promise.race([promptDone, guard.promise])
  } finally {
    guard.cleanup()
    live.abortTurn = null
    live.activeTurnId = null
  }
}

export async function setAcpConfigOption(
  live: AcpLiveSession,
  change: { readonly configId: string; readonly value: string },
  emit: (event: AgentChatStreamEvent) => void
): Promise<readonly AgentChatConfigOption[]> {
  const { configId, value } = change
  try {
    const res = await live.connection.agent.request('session/set_config_option', {
      sessionId: live.sessionId,
      configId,
      value
    })
    const next = normalizeConfigOptions(res)
    if (next.length > 0) live.configOptions = next
  } catch (err) {
    if (configId === 'mode') {
      await live.connection.agent.request('session/set_mode', {
        sessionId: live.sessionId,
        modeId: value
      })
      live.configOptions = applyModeUpdate(live.configOptions, value)
    } else if (configId === 'model') {
      await live.connection.agent.request('session/set_model', {
        sessionId: live.sessionId,
        modelId: value
      })
      live.configOptions = live.configOptions.map((o) =>
        o.id === 'model' ? { ...o, currentValue: value } : o
      )
    } else {
      throw err
    }
  }
  emit({ type: 'config_options', chatId: live.chatId, configOptions: live.configOptions })
  return live.configOptions
}

const SWITCH_TIMEOUT_MS = 30_000

/** 复用已存活的 ACP CLI 进程快速切换或新建会话，避免每次新建对话重新冷启动 CLI。 */
export async function switchAcpSession(
  live: AcpLiveSession,
  opts: {
    readonly mcp: { readonly running: boolean; readonly url: string; readonly token: string }
    readonly resumeSessionId?: string | null
    readonly emit: (event: AgentChatStreamEvent) => void
  }
): Promise<AcpLiveSession> {
  const created = await withTimeout(
    createOrLoadSession(live.connection, {
      cwd: live.cwd,
      mcpServers: buildMcpList(opts.mcp),
      resumeSessionId: opts.resumeSessionId,
      supportsLoadSession: live.supportsLoadSession,
      setReplaying: live.setReplaying,
      getReplayedCount: live.getReplayedCount
    }),
    { ms: SWITCH_TIMEOUT_MS, message: '切换 ACP 会话超时', exited: live.process.exited }
  )
  live.sessionId = created.sessionId
  live.resumed = created.resumed
  live.hasRemoteHistory = created.resumed
  live.lastActivityAt = Date.now()
  const nextConfigs = normalizeConfigOptions(created.raw)
  if (nextConfigs.length > 0) live.configOptions = nextConfigs
  emitInitialSessionState(opts.emit, live)
  return live
}

export async function cancelAcpTurn(live: AcpLiveSession): Promise<void> {
  try {
    await live.connection.agent.notify('session/cancel', { sessionId: live.sessionId })
  } catch {
    // 取消通知忽略远端已关闭的异常
  }
}
