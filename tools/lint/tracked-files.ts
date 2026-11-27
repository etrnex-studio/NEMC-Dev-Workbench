import { execFileSync } from 'node:child_process'

/** 已入库与将要入库（未被忽略）的文件，路径使用正斜杠。 */
export function trackedFiles(): string[] {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    encoding: 'utf8'
  })
    .split('\n')
    .filter(Boolean)
}
