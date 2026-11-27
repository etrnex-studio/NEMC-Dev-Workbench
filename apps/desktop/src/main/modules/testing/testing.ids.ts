/** 存档 ID 与时间戳：都会出现在目录名与文件名里，格式只在这里定义。 */
import { randomBytes } from 'node:crypto'

/** 存档 ID：s 加 10 位十六进制；也是会话名 nw-<id> 的一部分。 */
export const SAVE_ID = /^s[0-9a-f]{10}$/

export const newSaveId = (): string => `s${randomBytes(5).toString('hex')}`

/** 时间戳（本地时间）：YYYYMMDD-HHmmss，用于日志文件与快照目录。 */
export const STAMP = /^\d{8}-\d{6}$/

/** 历史日志在存档目录间的相对路径：<存档 ID>/<时间戳>.log。 */
export const STAMP_LOG_FILE = /^s[0-9a-f]{10}\/\d{8}-\d{6}\.log$/

const pad = (n: number): string => String(n).padStart(2, '0')

export function stampOf(at: number): string {
  const d = new Date(at)
  const date = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
  return `${date}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
}

/** stampOf 的逆运算；开头不是时间戳时为 0。 */
export function startedAtOf(stamp: string): number {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(stamp)
  if (!m) return 0
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number)
  return new Date(y ?? 0, (mo ?? 1) - 1, d, h, mi, s).getTime()
}
