/** 路径探测与 Windows .cmd 包装脚本解析：读不到一律视为否/空，不抛异常。 */
import { access, readFile, stat } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'

const MAX_CMD_BYTES = 64 * 1024
const CMD_COMMENT = /^(?:::|rem(?:\s|$))/i
const CMD_NODE_TARGET = /%dp0%[\\/]([^"\r\n\0]+\.(?:m?js|cjs))/i

export const pathExists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false
  )

export const isDirectory = (path: string): Promise<boolean> =>
  stat(path).then(
    (s) => s.isDirectory(),
    () => false
  )

export const isFile = (path: string): Promise<boolean> =>
  stat(path).then(
    (s) => s.isFile(),
    () => false
  )

function isWithinDir(baseDir: string, target: string): boolean {
  const rel = relative(baseDir, target)
  if (!rel || isAbsolute(rel)) return false
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !rel.startsWith('../')
}

function findCmdTargetInText(text: string): string | null {
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || CMD_COMMENT.test(line)) continue
    const match = line.match(CMD_NODE_TARGET)
    if (match?.[1]) return match[1]
  }
  return null
}

/** 从 npm/全局安装的 Windows .cmd 包装脚本中解析真实的 JS 入口路径（无 shell 执行必需）。 */
export async function resolveCmdNodeTarget(cmdFile: string): Promise<string | null> {
  const info = await stat(cmdFile).catch(() => null)
  if (!info || !info.isFile() || info.size > MAX_CMD_BYTES) return null
  const text = await readFile(cmdFile, 'utf8').catch(() => '')
  if (!text) return null
  const matched = findCmdTargetInText(text)
  if (!matched) return null
  const baseDir = resolve(dirname(cmdFile))
  const target = resolve(baseDir, matched.replaceAll('\\', '/'))
  if (!isWithinDir(baseDir, target)) return null
  return (await isFile(target)) ? target : null
}
