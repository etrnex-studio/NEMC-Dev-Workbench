/** 只监听本机回环地址的 HTTP 服务（MCP）；端口被占用或被系统保留时返回失败，不抛异常。 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { fail, ok, type Result } from '@workbench/shared'

export interface LocalListener {
  readonly port: number
  /** 关闭监听并断开所有连接（包括长连接的通知流）。 */
  close(): Promise<void>
}

type RequestHandler = (req: IncomingMessage, res: ServerResponse) => void

export type ListenLocal = (port: number, handler: RequestHandler) => Promise<Result<LocalListener>>

const UNAVAILABLE = new Set(['EADDRINUSE', 'EACCES', 'EADDRNOTAVAIL'])

export const listenLocal: ListenLocal = (port, handler) =>
  new Promise((resolve) => {
    const server = createServer(handler)
    server.once('error', (error: NodeJS.ErrnoException) => {
      const reason = error.code ?? error.message
      resolve(
        UNAVAILABLE.has(error.code ?? '')
          ? fail('invalid', `端口不可用：${port}（${reason}）`, {
              code: 'port_unavailable',
              params: { port }
            })
          : fail('internal', `无法监听 127.0.0.1:${port}：${reason}`, {
              code: 'listen_failed',
              params: { port }
            })
      )
    })
    server.listen(port, '127.0.0.1', () =>
      resolve(
        ok({
          port,
          close: () =>
            new Promise<void>((done) => {
              server.closeAllConnections()
              server.close(() => done())
            })
        })
      )
    )
  })
