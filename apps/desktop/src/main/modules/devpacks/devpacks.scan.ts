/** 扫描来源目录中的版本目录：只读目录与清单，不计算 MD5（docs/architecture/devpacks.md §3）。 */
import { readdir, stat } from 'node:fs/promises'
import { basename, join, resolve, sep } from 'node:path'
import type {
  DevPackSource,
  DevPackSourceKind,
  DevPackStatus,
  DevPackVersion
} from '../../../shared/dto/devpacks'
import type { McStudioLocator } from '../../infra/mcstudio-locator'
import { isFile } from '../../infra/fs-probe'
import { countMissing, EXECUTABLE, MANIFEST, readManifest } from './devpacks.manifest'
import { INSTALLED, updateIncomplete } from './devpacks.updates'
import { isVersionName, newestFirst } from './devpacks.version'
import { isDirectory } from '../../infra/fs-probe'

export type ScannedVersion = Omit<DevPackVersion, 'isDefault' | 'isLatest'>

/** 比较用的路径：绝对化、去掉末尾分隔符；Windows 不区分大小写。 */
export function normalizePath(path: string, platform: NodeJS.Platform): string {
  const full = resolve(path).replace(/[\\/]+$/, '')
  return platform === 'win32' ? full.toLowerCase() : full
}

/** child 是否就是 parent 或在它之下（两者都已经过 normalizePath）。 */
export const isInside = (child: string, parent: string): boolean =>
  child === parent || child.startsWith(parent + sep)

/** 官方工作站下载目录与用户添加的目录；present 为目录当前是否存在。 */
export async function listSources(
  found: Awaited<ReturnType<McStudioLocator>>,
  userDirs: readonly string[]
): Promise<DevPackSource[]> {
  const sources: Omit<DevPackSource, 'present'>[] = [
    ...(found
      ? [
          {
            kind: 'mcstudio' as const,
            path: join(found.downloadPath, 'game', 'MinecraftPE_Netease'),
            detectedBy: found.source
          }
        ]
      : []),
    ...userDirs.map((path) => ({ kind: 'custom' as const, path, detectedBy: 'user' as const }))
  ]
  return Promise.all(sources.map(async (s) => ({ ...s, present: await isDirectory(s.path) })))
}

/** 含可执行文件或清单的目录是一个版本目录。 */
async function isVersionDir(dir: string): Promise<boolean> {
  const found = await Promise.all([isFile(join(dir, EXECUTABLE)), isFile(join(dir, MANIFEST))])
  return found.some(Boolean)
}

/** 来源本身是版本目录时只有它；否则取名称像版本号、或含可执行文件与清单的子目录。 */
async function versionDirs(root: string): Promise<string[]> {
  if (await isVersionDir(root)) return [root]
  // 目录不存在或无权读取时视为没有版本
  const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
  const keep = await Promise.all(
    entries.map(async (entry) => {
      const dir = join(root, entry.name)
      const folder = entry.isDirectory() || (entry.isSymbolicLink() && (await isDirectory(dir)))
      return folder && (isVersionName(entry.name) || (await isVersionDir(dir))) ? dir : null
    })
  )
  return keep.filter((dir): dir is string => dir !== null)
}

function statusOf(exe: boolean, manifest: boolean, missing: number): DevPackStatus {
  if (!exe || missing > 0) return 'incomplete'
  return manifest ? 'ok' : 'unknown'
}

async function inspectVersion(dir: string, source: DevPackSourceKind): Promise<ScannedVersion> {
  const [exe, entries] = await Promise.all([isFile(join(dir, EXECUTABLE)), readManifest(dir)])
  const [missing, updating] = await Promise.all([
    entries ? countMissing(entries) : 0,
    source === 'mcstudio' ? updateIncomplete(dir) : false
  ])
  return {
    version: basename(dir),
    path: dir,
    source,
    status: statusOf(exe, entries !== null, missing),
    fileCount: entries ? entries.length : null,
    missing,
    updating
  }
}

/**
 * 版本目录的检查结果，按清单、已安装清单与可执行文件的大小和修改时间缓存：
 * 这些文件没有变化时不再解析清单、逐个检查上万个文件（打开开发测试页、启动测试时都会扫描）。
 */
export type ScanCache = Map<string, { readonly stamp: string; readonly version: ScannedVersion }>

async function stampOf(dir: string): Promise<string> {
  const parts = await Promise.all(
    [MANIFEST, INSTALLED, EXECUTABLE].map((name) =>
      stat(join(dir, name)).then(
        (s) => `${s.size}:${s.mtimeMs}`,
        () => '-'
      )
    )
  )
  return parts.join('|')
}

async function inspectCached(
  dir: string,
  source: DevPackSourceKind,
  cache: ScanCache
): Promise<ScannedVersion> {
  const stamp = await stampOf(dir)
  const hit = cache.get(dir)
  if (hit && hit.stamp === stamp && hit.version.source === source) return hit.version
  const version = await inspectVersion(dir, source)
  cache.set(dir, { stamp, version })
  return version
}

/** 扫描各来源的版本：按规范化路径去重（先出现的来源优先），新版本在前。 */
export async function scanVersions(
  sources: readonly DevPackSource[],
  options: { platform: NodeJS.Platform; cache: ScanCache }
): Promise<ScannedVersion[]> {
  const { platform, cache } = options
  const perSource = await Promise.all(
    sources
      .filter((s) => s.present)
      .map(async (s) => {
        const dirs = await versionDirs(s.path)
        return Promise.all(dirs.map((dir) => inspectCached(dir, s.kind, cache)))
      })
  )
  const unique = new Map<string, ScannedVersion>()
  for (const version of perSource.flat()) {
    const key = normalizePath(version.path, platform)
    if (!unique.has(key)) unique.set(key, version)
  }
  return [...unique.values()].sort((a, b) => newestFirst(a.version, b.version))
}
