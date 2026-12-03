/** 本机监听的启停：按设置打开、换端口或关闭；启停排队进行，状态与已连接的 Agent 交给界面。 */
import { isOk, type Failure } from '@workbench/shared'
import { createMcpHttp, type McpServer, type SessionInfo } from '@workbench/mcp-server'
import type { McpClientView, McpOverview } from '../../../shared/dto/mcp'
import type { ListenLocal, LocalListener } from '../../infra/http-listener'
import type { Logger } from '../../infra/logger'

export interface McpRuntime {
  apply(target: { readonly enabled: boolean; readonly port: number }): Promise<void>
  stop(): Promise<void>
  status(): Pick<McpOverview, 'state' | 'error'>
  clients(): readonly McpClientView[]
  /** 通知已连接的 Agent 重新读取工具列表。 */
  toolsChanged(): void
  /** 结束全部会话（换令牌后旧会话已不能通过校验）。 */
  dropSessions(): void
}

interface RuntimeDeps {
  readonly server: McpServer
  readonly listen: ListenLocal
  readonly token: () => string
  /** 状态或会话变化（界面刷新）。 */
  readonly changed: () => void
  readonly logger: Logger
}

const clientOf = (s: SessionInfo): McpClientView => ({
  id: s.id,
  name: s.client?.name ?? null,
  version: s.client?.version ?? '',
  startedAt: s.startedAt,
  lastSeen: s.lastSeen,
  calls: s.calls,
  connected: s.streaming
})

export function createRuntime(deps: RuntimeDeps): McpRuntime {
  let listener: LocalListener | null = null
  let error: Failure | null = null
  let queue: Promise<void> = Promise.resolve()
  const http = createMcpHttp({
    server: deps.server,
    token: deps.token,
    port: () => listener?.port ?? 0,
    allowedQueryKeys: ['mode', 'scope'],
    onActivity: deps.changed
  })

  function enqueue(task: () => Promise<void>): Promise<void> {
    const next = queue.then(task)
    queue = next.catch(() => undefined)
    return next
  }

  async function stop(): Promise<void> {
    if (!listener) return
    const current = listener
    listener = null
    http.closeAll()
    await current.close()
    deps.logger.info('mcp', `已停止监听 127.0.0.1:${current.port}`)
  }

  async function apply(target: { enabled: boolean; port: number }): Promise<void> {
    if (listener && (!target.enabled || listener.port !== target.port)) await stop()
    error = null
    if (target.enabled && !listener) {
      const result = await deps.listen(target.port, (req, res) => http.handle(req, res))
      if (isOk(result)) {
        listener = result.value
        deps.logger.info('mcp', `正在监听 127.0.0.1:${target.port}`)
      } else {
        error = result
        deps.logger.warn('mcp', result.message)
      }
    }
    deps.changed()
  }

  return {
    apply: (target) => enqueue(() => apply(target)),
    stop: () => enqueue(() => stop()),
    status: () => ({
      state: listener ? 'running' : error ? 'error' : 'stopped',
      error: error && { code: error.code ?? error.kind, message: error.message, ...paramsOf(error) }
    }),
    clients: () =>
      http
        .sessions()
        .map(clientOf)
        .sort((a, b) => b.lastSeen - a.lastSeen),
    toolsChanged: () => http.notify('notifications/tools/list_changed'),
    dropSessions: () => {
      http.closeAll()
      deps.changed()
    }
  }
}

const paramsOf = (f: Failure) => (f.params ? { params: f.params } : {})
