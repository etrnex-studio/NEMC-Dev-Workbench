/** 解开的上传包：全部条目（含空目录）与按需读取文件内容；不跟随符号链接与目录联接。 */
import { open, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

export interface PackageEntry {
  /** 包内路径，/ 分隔，目录不带结尾的 /。 */
  readonly path: string
  readonly dir: boolean
  readonly size: number
}

export interface PackageTree {
  /** 按路径排序。 */
  readonly entries: readonly PackageEntry[]
  /** 读取文件开头的至多 maxBytes 字节；不存在或不是文件时为 null。 */
  read(path: string, maxBytes: number): Promise<Uint8Array | null>
}

const MAX_ENTRIES = 100_000

export const byPath = (a: PackageEntry, b: PackageEntry): number =>
  a.path < b.path ? -1 : a.path > b.path ? 1 : 0

async function listAll(root: string): Promise<PackageEntry[]> {
  const out: PackageEntry[] = []
  const walk = async (dir: string, rel: string): Promise<void> => {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const path = rel ? `${rel}/${item.name}` : item.name
      const full = join(dir, item.name)
      if (item.isDirectory()) {
        out.push({ path, dir: true, size: 0 })
        await walk(full, path)
      } else if (item.isFile()) {
        out.push({ path, dir: false, size: (await stat(full)).size })
      }
      if (out.length > MAX_ENTRIES) throw new RangeError(`文件超过 ${MAX_ENTRIES} 个`)
    }
  }
  await walk(root, '')
  return out.sort(byPath)
}

async function readHead(file: string, maxBytes: number): Promise<Uint8Array | null> {
  const handle = await open(file, 'r').catch(() => null)
  if (!handle) return null
  try {
    const info = await handle.stat()
    if (!info.isFile()) return null
    const buffer = Buffer.alloc(Math.min(info.size, maxBytes))
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0)
    return buffer.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
}

/** 列出 root（解开上传包的目录）下的全部条目。 */
export async function readPackageTree(root: string): Promise<PackageTree> {
  const entries = await listAll(root)
  const files = new Set(entries.filter((e) => !e.dir).map((e) => e.path))
  return {
    entries,
    read: (path, maxBytes) =>
      files.has(path) ? readHead(join(root, ...path.split('/')), maxBytes) : Promise.resolve(null)
  }
}
