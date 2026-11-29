/** 版本目录的占用空间：递归统计文件大小（不跟随链接），按目录与清单的修改时间缓存。 */
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { MANIFEST } from './devpacks.manifest'

const BATCH = 64
const cache = new Map<string, { key: number; bytes: number }>()

async function filesUnder(root: string): Promise<string[]> {
  // 不存在或无权读取时按空目录处理
  const entries = await readdir(root, { recursive: true, withFileTypes: true }).catch(() => [])
  return entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name))
}

async function sumSizes(files: readonly string[]): Promise<number> {
  let total = 0
  for (let i = 0; i < files.length; i += BATCH) {
    const sizes = await Promise.all(
      files.slice(i, i + BATCH).map((f) =>
        stat(f).then(
          (s) => s.size,
          () => 0
        )
      )
    )
    total += sizes.reduce((a, b) => a + b, 0)
  }
  return total
}

/** 版本目录的修改时间与清单的修改时间之和作为缓存键：更新或修复后重新统计。 */
async function cacheKey(dir: string): Promise<number> {
  const [dirTime, manifestTime] = await Promise.all([
    stat(dir).then(
      (s) => s.mtimeMs,
      () => 0
    ),
    stat(join(dir, MANIFEST)).then(
      (s) => s.mtimeMs,
      () => 0
    )
  ])
  return dirTime + manifestTime
}

export async function dirSize(dir: string): Promise<number> {
  const key = await cacheKey(dir)
  const cached = cache.get(dir)
  if (cached?.key === key) return cached.bytes
  const bytes = await sumSizes(await filesUnder(dir))
  cache.set(dir, { key, bytes })
  return bytes
}
