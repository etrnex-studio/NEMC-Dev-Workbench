/** 目录树的统计、复制、移动与删除：一律不跟随符号链接与目录联接（测试存档里挂着指向源码的联接）。 */
import type { Dirent } from 'node:fs'
import { copyFile, lstat, mkdir, readdir, rename, rm, rmdir, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { getProcessWorkerHost } from './process-worker-host'

const entriesOf = (dir: string): Promise<Dirent[]> =>
  readdir(dir, { withFileTypes: true }).catch(() => [])

/**
 * 删除临时目录，不抛出：Windows 上杀毒软件或刚结束的子进程可能短暂占用文件，重试几次；仍失败时返回 false，
 * 由调用方记日志，不让清理的失败顶掉真正的结果。
 */
export async function removeTemp(path: string): Promise<boolean> {
  try {
    await rm(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    return true
  } catch {
    // 留下的临时目录在下次启动时清理
    return false
  }
}

/** 删除 dir 下名称以 prefix 开头的临时目录（上次运行中断留下的）；dir 不存在时什么也不做。 */
export async function sweepTemp(dir: string, prefix: string): Promise<void> {
  for (const entry of await entriesOf(dir)) {
    if (entry.isDirectory() && entry.name.startsWith(prefix))
      await removeTemp(join(dir, entry.name))
  }
}

async function treeSizeDirect(path: string): Promise<number> {
  const info = await lstat(path).catch(() => null)
  if (!info || info.isSymbolicLink()) return 0
  if (!info.isDirectory()) return info.size
  let total = 0
  for (const entry of await entriesOf(path)) total += await treeSizeDirect(join(path, entry.name))
  return total
}

/** 目录占用的字节数；链接本身不计，也不进入。优先在工作线程中统计以避免占满主进程线程池。 */
export async function treeSize(path: string): Promise<number> {
  const host = getProcessWorkerHost()
  if (!host) return treeSizeDirect(path)
  return host.treeSize(path).catch(() => treeSizeDirect(path))
}

/** 统计多个目录占用的总字节数；在工作线程中单次请求完成，失败时回退到直接统计。 */
export async function treeSizeSum(paths: readonly string[]): Promise<number> {
  if (paths.length === 0) return 0
  const host = getProcessWorkerHost()
  if (host) {
    try {
      return await host.treeSizeSum(paths)
    } catch {
      // 工作线程异常退出时回退直接统计
    }
  }
  return (await Promise.all(paths.map(treeSizeDirect))).reduce((a, b) => a + b, 0)
}

/** 删除目录树：链接与联接只摘掉链接本身，绝不删除它指向的内容。 */
export async function removeTree(path: string): Promise<void> {
  const info = await lstat(path).catch(() => null)
  if (!info) return
  if (info.isSymbolicLink()) {
    // Windows 上目录联接用 rmdir 摘除，文件符号链接用 unlink
    await rmdir(path).catch(() => unlink(path))
    return
  }
  if (!info.isDirectory()) return unlink(path)
  for (const entry of await entriesOf(path)) await removeTree(join(path, entry.name))
  await rmdir(path)
}

/** 复制目录树：跳过链接与联接（由使用方下次运行时重建）。 */
export async function copyTree(src: string, dest: string): Promise<void> {
  const info = await lstat(src)
  if (info.isSymbolicLink()) return
  if (!info.isDirectory()) {
    await mkdir(dirname(dest), { recursive: true })
    return copyFile(src, dest)
  }
  await mkdir(dest, { recursive: true })
  for (const entry of await entriesOf(src)) {
    await copyTree(join(src, entry.name), join(dest, entry.name))
  }
}

/** 移动目录树：同一磁盘直接改名，跨磁盘复制后删除原处；目标已存在时失败。 */
export async function moveTree(src: string, dest: string): Promise<void> {
  if (await lstat(dest).catch(() => null)) throw new Error(`目标已存在：${dest}`)
  await mkdir(dirname(dest), { recursive: true })
  try {
    await rename(src, dest)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error
    await copyTree(src, dest)
    await removeTree(src)
  }
}
