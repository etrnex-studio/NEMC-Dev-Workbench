import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

/** 已入库与将要入库（未被忽略且工作区仍存在）的文件，路径使用正斜杠。 */
export function trackedFiles(): string[] {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    encoding: 'utf8'
  })
    .split('\n')
    .filter((file) => Boolean(file) && existsSync(file))
}
