/** 自动检测的候选解释器：Python 2.7 的默认安装位置、PATH，以及 py 启动器登记的解释器。 */
import { join } from 'node:path'
import type { ExecutableFinder, HostInfo } from '../../infra/executables'
import type { ProcessRunner } from '../../infra/process-runner'
import { isFile } from '../../infra/fs-probe'

export interface LocateDeps {
  readonly run: ProcessRunner
  readonly find: ExecutableFinder
  readonly host: HostInfo
}

/** 每个候选都要运行一次确认版本，数量有上限。 */
const MAX_CANDIDATES = 8
const LAUNCHER_TIMEOUT = 5000

/** Python 2.7 安装程序的默认位置（所有用户为系统盘根目录，单个用户为 LOCALAPPDATA）。 */
function commonDirs({ platform, env }: HostInfo): string[] {
  if (platform !== 'win32') return []
  return [
    `${env['SystemDrive'] ?? 'C:'}\\Python27`,
    env['ProgramFiles'] && join(env['ProgramFiles'], 'Python27'),
    env['ProgramFiles(x86)'] && join(env['ProgramFiles(x86)'], 'Python27'),
    env['LOCALAPPDATA'] && join(env['LOCALAPPDATA'], 'Programs', 'Python', 'Python27')
  ].filter((d): d is string => Boolean(d))
}

// 应用商店的 python.exe、py.exe 是别名：没装时只提示去商店安装，Python 2.7 也不在商店里
const isStoreAlias = (path: string): boolean => /[\\/]WindowsApps[\\/]/i.test(path)

/** `py -0p` 列出的解释器路径（`-2.7-64  C:\…\python.exe` 或 `-V:2.7  C:\…\python.exe *`）。 */
export function parseLauncherList(output: string): string[] {
  return [...output.matchAll(/[A-Za-z]:\\[^\r\n*]*?\.exe/gi)].map((m) => m[0].trim())
}

/** 只列出 py 启动器已登记的解释器，不让它启动或安装任何版本。 */
async function fromLauncher(deps: LocateDeps, cwd: string): Promise<string[]> {
  const [launcher] = (await deps.find('py', [])).filter((p) => !isStoreAlias(p))
  if (!launcher) return []
  const listed = await deps.run(launcher, ['-0p'], { cwd, timeoutMs: LAUNCHER_TIMEOUT })
  return listed.code === 0 ? parseLauncherList(listed.stdout) : []
}

async function fromCommonDirs(host: HostInfo): Promise<string[]> {
  const paths = commonDirs(host).map((dir) => join(dir, 'python.exe'))
  const found = await Promise.all(paths.map(async (p) => ((await isFile(p)) ? p : null)))
  return found.filter((p): p is string => p !== null)
}

/** 去重（不区分大小写）、去掉商店别名后的候选，按默认位置 → PATH → py 启动器的顺序；各来源同时查找。 */
export async function candidates(deps: LocateDeps, cwd: string): Promise<string[]> {
  const sources = await Promise.all([
    fromCommonDirs(deps.host),
    deps.find('python2', []),
    deps.find('python', []),
    fromLauncher(deps, cwd)
  ])
  const seen = new Set<string>()
  return sources
    .flat()
    .filter((path) => {
      const key = path.toLowerCase()
      if (isStoreAlias(path) || seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, MAX_CANDIDATES)
}
