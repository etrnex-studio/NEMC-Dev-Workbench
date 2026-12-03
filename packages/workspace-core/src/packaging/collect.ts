/** 列出要打包的文件与目录（空目录也列出）；不跟随符号链接与目录联接。 */
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { isPackageSkipped, PACKAGE_SKIP } from '../project/exclude'

export { isPackageSkipped }

export interface CollectedEntry {
  /** 相对起点、正斜杠分隔；目录以 / 结尾。 */
  readonly path: string
  /** 相对源根目录的正斜杠路径（不含 prefix，目录不带结尾 `/`）。 */
  readonly relPath: string
  readonly source: string
  readonly modified: Date
  readonly size: number
}

export interface CollectOptions {
  readonly maxEntries: number
  readonly maxBytes: number
  /** 只对 root 的直接子项生效的额外跳过规则。 */
  readonly skipTop?: (name: string) => boolean
}

/** 深度优先列出 root 下的全部条目，prefix 为它们在压缩包里的前缀（可以为空）；超出上限时抛出 RangeError。 */
export async function collectTree(
  root: string,
  prefix: string,
  limits: CollectOptions
): Promise<CollectedEntry[]> {
  const out: CollectedEntry[] = []
  let bytes = 0
  const walk = async (dir: string, rel: string, sourceRel: string): Promise<void> => {
    const items = await readdir(dir, { withFileTypes: true })
    items.sort((a, b) => a.name.localeCompare(b.name))
    for (const item of items) {
      if (PACKAGE_SKIP.has(item.name) || item.isSymbolicLink()) continue
      if (dir === root && limits.skipTop?.(item.name)) continue
      const source = join(dir, item.name)
      const path = `${rel}${item.name}`
      const relPath = sourceRel ? `${sourceRel}/${item.name}` : item.name
      const info = await stat(source)
      if (item.isDirectory()) {
        out.push({ path: `${path}/`, relPath, source, modified: info.mtime, size: 0 })
        await walk(source, `${path}/`, relPath)
      } else if (item.isFile()) {
        bytes += info.size
        out.push({ path, relPath, source, modified: info.mtime, size: info.size })
      }
      if (out.length > limits.maxEntries) throw new RangeError('文件数超过上限')
      if (bytes > limits.maxBytes) throw new RangeError('内容超过大小上限')
    }
  }
  await walk(root, prefix, '')
  return out
}
