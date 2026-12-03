/** 项目封面（包图标）与最近修改时间；图标按文件路径与修改时间缓存，避免每次列表都重新读取。 */
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { markerPath } from '../projects.marker'

const MAX_ICON_BYTES = 256 * 1024
const MAX_ICON_CACHE = 64
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47])
const iconCache = new Map<string, { mtime: number; url: string }>()

function putIconCache(file: string, entry: { mtime: number; url: string }): void {
  iconCache.delete(file)
  iconCache.set(file, entry)
  while (iconCache.size > MAX_ICON_CACHE) {
    const oldest = iconCache.keys().next().value
    if (oldest === undefined) break
    iconCache.delete(oldest)
  }
}

async function mtimeOf(path: string): Promise<number | null> {
  try {
    return (await stat(path)).mtimeMs
  } catch {
    // 不存在的文件不参与比较
    return null
  }
}

async function iconAt(file: string): Promise<string> {
  try {
    const info = await stat(file)
    if (!info.isFile() || info.size > MAX_ICON_BYTES) return ''
    const cached = iconCache.get(file)
    if (cached?.mtime === info.mtimeMs) {
      putIconCache(file, cached)
      return cached.url
    }
    const bytes = await readFile(file)
    const url = bytes.subarray(0, 4).equals(PNG_SIGNATURE)
      ? `data:image/png;base64,${bytes.toString('base64')}`
      : ''
    putIconCache(file, { mtime: info.mtimeMs, url })
    return url
  } catch {
    // 没有图标时界面显示名称首字
    return ''
  }
}

/** 按包的顺序取第一个 pack_icon.png（只接受不超过 256 KB 的 PNG）。 */
export async function projectIcon(dir: string, packPaths: readonly string[]): Promise<string> {
  for (const path of packPaths) {
    const url = await iconAt(join(dir, path, 'pack_icon.png'))
    if (url) return url
  }
  return ''
}

/** 标记文件、各包目录与 manifest.json 中最近的修改时间。 */
export async function projectModifiedAt(
  dir: string,
  packPaths: readonly string[]
): Promise<number | null> {
  const files = [
    markerPath(dir),
    ...packPaths.flatMap((path) => [join(dir, path), join(dir, path, 'manifest.json')])
  ]
  const times = (await Promise.all(files.map(mtimeOf))).filter((t): t is number => t !== null)
  return times.length ? Math.round(Math.max(...times)) : null
}
