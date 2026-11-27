/** 查找本机的 mcdk.exe：环境变量、PATH、工作台下载目录，以及常见位置的浅层扫描。 */
import { compareVersions } from '@workbench/shared'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { McdkSource } from '../../../shared/dto/mcdk'
import type { ExecutableFinder, HostInfo } from '../../infra/executables'
import { versionOfTag } from './mcdk.version'
import { isDirectory, isFile } from '../../infra/fs-probe'

const EXE = 'mcdk.exe'

export interface Candidate {
  readonly path: string
  readonly source: McdkSource
}

/** 扫描的上限：深度、访问的目录数与总时长。 */
const SCAN_DEPTH = 5
const SCAN_DIRS = 4000
const SCAN_MS = 4000
const SKIP = new Set(['node_modules', '.git', '$Recycle.Bin', 'Windows', 'ProgramData'])

const subdirs = async (dir: string): Promise<string[]> =>
  (await readdir(dir, { withFileTypes: true }).catch(() => []))
    .filter((d) => d.isDirectory() && !SKIP.has(d.name))
    .map((d) => join(dir, d.name))

/** MCDK_PATH 可以指向 mcdk.exe，也可以指向它所在的目录。 */
export async function fromEnv(host: HostInfo): Promise<Candidate | null> {
  const value = host.env['MCDK_PATH']?.trim()
  if (!value) return null
  for (const path of [value, join(value, EXE)]) {
    if (path.toLowerCase().endsWith('.exe') && (await isFile(path))) return { path, source: 'env' }
  }
  return null
}

export async function fromPath(find: ExecutableFinder): Promise<Candidate | null> {
  const [found] = await find('mcdk', [])
  return found ? { path: found, source: 'path' } : null
}

/** 工作台下载目录：<存储>/toolkits/MCDevTool/<标签>/mcdk.exe，取版本最高的一个。 */
export async function fromDownloads(root: string): Promise<Candidate | null> {
  const tags = (await readdir(root).catch(() => []))
    .filter((t) => versionOfTag(t) !== null)
    .sort((a, b) => compareVersions(versionOfTag(b) ?? '0', versionOfTag(a) ?? '0'))
  for (const tag of tags) {
    const path = join(root, tag, EXE)
    if (await isFile(path)) return { path, source: 'downloaded' }
  }
  return null
}

/** 常见位置：各固定盘根目录下的工具目录、用户目录与 VS Code 扩展目录。 */
async function scanRoots(host: HostInfo): Promise<string[]> {
  const home = host.env['USERPROFILE'] ?? ''
  const drives: string[] = []
  for (const letter of 'CDEFGHIJ')
    if (await isDirectory(`${letter}:\\`)) drives.push(`${letter}:\\`)
  const named = ['MCDevTool', 'mcdk', 'MCDK', 'Tools', 'tools']
  return [
    ...drives.flatMap((d) => named.map((n) => join(d, n))),
    ...(home
      ? ['MCDevTool', 'Downloads', join('.vscode', 'extensions')].map((n) => join(home, n))
      : [])
  ]
}

/** 广度优先扫描常见位置，返回找到的全部 mcdk.exe；有深度、目录数与时间上限。 */
export async function scanCommon(host: HostInfo): Promise<string[]> {
  if (host.platform !== 'win32') return []
  const deadline = Date.now() + SCAN_MS
  const found: string[] = []
  let level = await scanRoots(host)
  let visited = 0
  for (let depth = 0; depth <= SCAN_DEPTH && level.length; depth += 1) {
    const next: string[] = []
    for (const dir of level) {
      if (visited++ > SCAN_DIRS || Date.now() > deadline) return found
      if (await isFile(join(dir, EXE))) found.push(join(dir, EXE))
      next.push(...(await subdirs(dir)))
    }
    level = next
  }
  return found
}
