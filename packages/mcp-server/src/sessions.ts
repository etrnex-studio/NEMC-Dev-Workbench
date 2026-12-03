/**
 * Streamable HTTP 的会话：initialize 时创建，客户端以 Mcp-Session-Id 头带回；数量有上限，超出时淘汰最久未用的。
 * 没有打开通知流且闲置超过一段时间的会话自动结束（有的客户端退出时不发 DELETE）。
 */
import { randomUUID } from 'node:crypto'
import type { ServerResponse } from 'node:http'
import type { McpClient, McpSessionState } from './server'

export interface Session extends McpSessionState {
  readonly id: string
  readonly startedAt: number
  lastSeen: number
  calls: number
  /** 当前仍在执行中的请求数；非零时禁止被 LRU 淘汰或空闲清理。 */
  inFlight: number
  /** GET 打开的通知流（服务端推送工具列表变化）；没有时为 null。 */
  stream: ServerResponse | null
}

/** 给界面显示的会话信息。 */
export interface SessionInfo {
  readonly id: string
  readonly client: McpClient | null
  readonly startedAt: number
  readonly lastSeen: number
  readonly calls: number
  readonly streaming: boolean
  readonly query?: Readonly<Record<string, string>>
}

export interface SessionTable {
  create(query?: Readonly<Record<string, string>>): Session | null
  get(id: string): Session | undefined
  remove(id: string): boolean
  all(): readonly Session[]
  clear(): void
}

const closeStream = (session: Session): void => {
  session.stream?.end()
  session.stream = null
}

/** 闲置多久后结束没有通知流的会话。 */
const IDLE_MS = 30 * 60_000

function pruneIdle(
  sessions: Map<string, Session>,
  clock: { readonly now: () => number; readonly idleMs: number }
): void {
  for (const s of sessions.values()) {
    if (!s.stream && s.inFlight === 0 && clock.now() - s.lastSeen > clock.idleMs) {
      sessions.delete(s.id)
    }
  }
}

function evictIdle(sessions: Map<string, Session>): boolean {
  const idle = [...sessions.values()].filter((s) => s.inFlight === 0)
  const noStream = idle.filter((s) => s.stream === null)
  const pool = noStream.length > 0 ? noStream : idle
  const oldest = pool.sort((a, b) => a.lastSeen - b.lastSeen)[0]
  if (!oldest) return false
  closeStream(oldest)
  sessions.delete(oldest.id)
  return true
}

export function createSessionTable(
  limit: number,
  clock: { readonly now: () => number; readonly idleMs: number } = {
    now: Date.now,
    idleMs: IDLE_MS
  }
): SessionTable {
  const sessions = new Map<string, Session>()
  return {
    create(query) {
      pruneIdle(sessions, clock)
      while (sessions.size >= limit) {
        if (!evictIdle(sessions)) return null
      }
      const at = clock.now()
      const hasQuery = query !== undefined && Object.keys(query).length > 0
      const session: Session = {
        id: randomUUID(),
        startedAt: at,
        lastSeen: at,
        calls: 0,
        inFlight: 0,
        stream: null,
        client: null,
        protocolVersion: null,
        ...(hasQuery ? { query } : {})
      }
      sessions.set(session.id, session)
      return session
    },
    get(id) {
      pruneIdle(sessions, clock)
      return sessions.get(id)
    },
    remove(id) {
      const session = sessions.get(id)
      if (!session) return false
      closeStream(session)
      return sessions.delete(id)
    },
    all() {
      pruneIdle(sessions, clock)
      return [...sessions.values()]
    },
    clear() {
      for (const session of sessions.values()) closeStream(session)
      sessions.clear()
    }
  }
}

export const infoOf = (s: Session): SessionInfo => ({
  id: s.id,
  client: s.client,
  startedAt: s.startedAt,
  lastSeen: s.lastSeen,
  calls: s.calls,
  streaming: s.stream !== null,
  ...(s.query ? { query: s.query } : {})
})
