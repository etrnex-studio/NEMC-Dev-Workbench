/** 本机的 IPv4 TCP 表（netstat -ano -p tcp）：本地端口、远端地址、状态与所属进程。状态字在各语言的 Windows 上都是英文。 */
import { join } from 'node:path'
import { fail, ok, type Result } from '@workbench/shared'
import type { ProcessRunner } from './process-runner'

export interface TcpRow {
  readonly localPort: number
  readonly remote: string
  readonly state: string
  readonly pid: number
}

/** 数据行为“协议 本地地址 远端地址 状态 进程号”五列；表头随系统语言变化，跳过。 */
export function parseNetstat(text: string): TcpRow[] {
  const rows: TcpRow[] = []
  for (const line of text.split(/\r?\n/)) {
    const [proto, local = '', remote = '', state = '', pid = '', ...rest] = line.trim().split(/\s+/)
    if (proto !== 'TCP' || rest.length > 0) continue
    const port = Number(local.split(':').at(-1))
    if (Number.isInteger(port) && /^\d+$/.test(pid)) {
      rows.push({ localPort: port, remote, state, pid: Number(pid) })
    }
  }
  return rows
}

export async function readTcpTable(run: ProcessRunner): Promise<Result<TcpRow[]>> {
  const exe = join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'netstat.exe')
  const result = await run(exe, ['-ano', '-p', 'tcp'], { timeoutMs: 10_000 })
  return result.code === 0
    ? ok(parseNetstat(result.stdout))
    : fail('unknown', '无法读取本机的 TCP 连接表', { code: 'netstat_failed' })
}
