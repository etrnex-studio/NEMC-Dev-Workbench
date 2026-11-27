/** 版本目录中的清单 patch.json：读取 md5 表、检查清单中的文件是否存在。 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isFile } from '../../infra/fs-probe'

export const MANIFEST = 'patch.json'
export const EXECUTABLE = 'Minecraft.Windows.exe'

// 只检查文件是否存在时的并发上限；清单通常有上万个文件
const STAT_LIMIT = 64
const BOM = 0xfeff

export interface ManifestEntry {
  /** 清单中的原始相对路径。 */
  readonly key: string
  /** 版本目录下的绝对路径；越出版本目录的条目为 null。 */
  readonly file: string | null
  readonly md5: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** 清单路径的斜杠方向不定；含 .. 或盘符的条目不在版本目录内，不读取。 */
function resolveEntry(dir: string, key: string): string | null {
  const parts = key.split(/[\\/]+/).filter((p) => p !== '' && p !== '.')
  if (parts.length === 0 || parts.some((p) => p === '..' || p.includes(':'))) return null
  return join(dir, ...parts)
}

/** 解析 patch.json 的文本（允许 BOM）；没有 md5 表时为 null。 */
export function parseManifest(text: string, dir: string): ManifestEntry[] | null {
  let data: unknown
  try {
    data = JSON.parse(text.charCodeAt(0) === BOM ? text.slice(1) : text)
  } catch {
    // 无法解析的清单与没有清单同样处理：完整性无法判断
    return null
  }
  if (!isRecord(data) || !isRecord(data['md5'])) return null
  return Object.entries(data['md5']).flatMap(([key, md5]) =>
    typeof md5 === 'string' ? [{ key, file: resolveEntry(dir, key), md5: md5.toLowerCase() }] : []
  )
}

/** 读取版本目录的清单；文件不存在或无法读取时为 null。 */
export async function readManifest(dir: string): Promise<ManifestEntry[] | null> {
  const text = await readFile(join(dir, MANIFEST), 'utf8').catch(() => null)
  return text === null ? null : parseManifest(text, dir)
}

interface PoolOptions {
  readonly limit: number
  /** 返回 true 时不再取新的任务。 */
  readonly stop?: () => boolean
}

/** 以固定并发逐个执行任务。 */
export async function runPool<T>(
  items: readonly T[],
  options: PoolOptions,
  task: (item: T) => Promise<void>
): Promise<void> {
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length && !options.stop?.()) {
      const item = items[next++]
      if (item !== undefined) await task(item)
    }
  }
  await Promise.all(Array.from({ length: Math.min(options.limit, items.length) }, worker))
}

/** 清单中列出但不存在的文件数；只检查存在性，不计算 MD5。 */
export async function countMissing(entries: readonly ManifestEntry[]): Promise<number> {
  let missing = 0
  await runPool(entries, { limit: STAT_LIMIT }, async (entry) => {
    if (!entry.file || !(await isFile(entry.file))) missing++
  })
  return missing
}
