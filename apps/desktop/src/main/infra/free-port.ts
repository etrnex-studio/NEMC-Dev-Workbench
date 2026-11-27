import { createServer } from 'node:net'

/** 本机回环地址上的一个空闲 TCP 端口（由系统分配，随即释放）。 */
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => (port ? resolve(port) : reject(new Error('没有拿到空闲端口'))))
    })
  })
}
