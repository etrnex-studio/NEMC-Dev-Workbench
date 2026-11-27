import { access, constants } from 'node:fs/promises'
import { delimiter, join } from 'node:path'

/** 可执行文件的候选路径：PATH 中的目录在前，常见安装位置在后，去重并只保留存在的文件。 */
export type ExecutableFinder = (name: string, extraDirs: readonly string[]) => Promise<string[]>

const exists = (file: string): Promise<boolean> =>
  access(file, process.platform === 'win32' ? constants.F_OK : constants.X_OK).then(
    () => true,
    () => false
  )

// Windows 上只找 .exe：不经 shell 时 Node 拒绝直接运行 .cmd 与 .bat
const fileNames = (name: string): string[] =>
  process.platform === 'win32' ? [`${name}.exe`] : [name]

export const findExecutable: ExecutableFinder = async (name, extraDirs) => {
  const dirs = [...(process.env['PATH'] ?? '').split(delimiter), ...extraDirs].filter(Boolean)
  const candidates = [...new Set(dirs.flatMap((dir) => fileNames(name).map((n) => join(dir, n))))]
  const found = await Promise.all(candidates.map(async (c) => ((await exists(c)) ? c : null)))
  return found.filter((c): c is string => c !== null)
}

/** 系统相关的环境信息，注入给需要按平台区分的模块。 */
export interface HostInfo {
  readonly platform: NodeJS.Platform
  readonly env: Readonly<Record<string, string | undefined>>
}

export const hostInfo = (): HostInfo => ({ platform: process.platform, env: process.env })
