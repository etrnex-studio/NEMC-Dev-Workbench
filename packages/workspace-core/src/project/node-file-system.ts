import { readdir, readFile, stat } from 'node:fs/promises'
import type { DirEntry, FileSystemPort } from '../ports'

/** 单个文本文件的读取上限，避免把误选的大文件当作配置读入内存。 */
const MAX_TEXT_BYTES = 4 * 1024 * 1024

async function readText(path: string): Promise<string | null> {
  try {
    const info = await stat(path)
    if (!info.isFile() || info.size > MAX_TEXT_BYTES) return null
    return await readFile(path, 'utf8')
  } catch {
    // 不存在或无权限都按“读不到”处理，由调用方决定如何提示
    return null
  }
}

async function list(dir: string): Promise<DirEntry[] | null> {
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    const out: DirEntry[] = []
    // 符号链接与目录联接不列出，避免扫描时成环或跑出所选目录
    for (const entry of entries) {
      if (entry.isDirectory()) out.push({ name: entry.name, kind: 'dir' })
      else if (entry.isFile()) out.push({ name: entry.name, kind: 'file' })
    }
    return out
  } catch {
    // 不存在或不是目录
    return null
  }
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false
  )
}

/** 基于 node:fs/promises 的只读文件访问。 */
export function createNodeFileSystem(): FileSystemPort {
  return { readText, list, exists }
}
