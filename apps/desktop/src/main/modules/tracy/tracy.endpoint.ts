/**
 * 游戏里的 Tracy 客户端在 8086–8105 中的一个端口监听，同一时间只接受一个连接。规则与 MCDK 相同：
 * 只认这个进程的监听端口；有多个时不猜；已有连接（MCDK 正在采集或已有 Tracy 连着）时视为被占用。
 */
import { fail, ok, type Result } from '@workbench/shared'
import type { TcpRow } from '../../infra/tcp-table'

const FIRST_PORT = 8086
const LAST_PORT = 8105

/** 唯一的监听端口；有多个时为 null（交给 Tracy 的发现列表选择）。 */
export function endpointOf(rows: readonly TcpRow[], pid: number): Result<number | null> {
  const ports = new Set(
    rows
      .filter((r) => r.pid === pid && r.state === 'LISTENING')
      .map((r) => r.localPort)
      .filter((port) => port >= FIRST_PORT && port <= LAST_PORT)
  )
  const [port] = ports
  if (port === undefined) {
    return fail('invalid', '游戏没有在 8086–8105 开启 Tracy 监听', { code: 'tracy_no_endpoint' })
  }
  if (ports.size > 1) return ok(null)
  const busy = rows.some((r) => r.pid === pid && r.localPort === port && r.state === 'ESTABLISHED')
  return busy
    ? fail(
        'invalid',
        '游戏的 Tracy 监听已被占用：可能正在做 Native 性能分析，或已有 Tracy 连着它',
        {
          code: 'tracy_busy'
        }
      )
    : ok(port)
}
