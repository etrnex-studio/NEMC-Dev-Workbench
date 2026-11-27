/**
 * 本机能判断的更新状态（官方最新版本无法获取：官方版本列表需要官方工作站内部生成的请求令牌）：
 * 版本目录的 current.json 与 patch.json 不一致时更新尚未完成；gamecache\x64_mc 中的压缩包表示正在下载。
 */
import { readdir, readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { MANIFEST } from './devpacks.manifest'
import { isVersionName } from './devpacks.version'

export const INSTALLED = 'current.json'
const BOM = 0xfeff

async function md5Table(file: string): Promise<Record<string, unknown> | null> {
  const text = await readFile(file, 'utf8').catch(() => null)
  if (text === null) return null
  try {
    const data = JSON.parse(text.charCodeAt(0) === BOM ? text.slice(1) : text) as {
      md5?: unknown
    }
    return data.md5 && typeof data.md5 === 'object' ? (data.md5 as Record<string, unknown>) : null
  } catch {
    // 无法解析时按没有清单处理
    return null
  }
}

/**
 * 官方工作站的版本：patch.json 是目标清单，current.json 是已经装好的清单，两者的 md5 表不同说明更新还没有完成。
 * 缺少任一清单时无法判断，按已完成处理。
 */
export async function updateIncomplete(dir: string): Promise<boolean> {
  const [target, installed] = await Promise.all([
    md5Table(join(dir, MANIFEST)),
    md5Table(join(dir, INSTALLED))
  ])
  if (!target || !installed) return false
  const keys = Object.keys(target)
  if (keys.length !== Object.keys(installed).length) return true
  return keys.some((key) => installed[key] !== target[key])
}

/** 官方工作站正在下载的版本：下载目录 gamecache\x64_mc 中以版本号命名的压缩包。 */
export async function downloadingVersions(downloadPath: string): Promise<string[]> {
  const names = await readdir(join(downloadPath, 'gamecache', 'x64_mc')).catch(() => [] as string[])
  return names
    .filter((name) => name.toLowerCase().endsWith('.zip'))
    .map((name) => basename(name, '.zip'))
    .filter(isVersionName)
}
