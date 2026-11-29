import { createHash } from 'node:crypto'
import { readdir, readFile, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { writeAtomically } from '../../infra/json-store'

interface CachedText {
  readonly text: string
  readonly lastModified: string | null
}

export interface DocsCache {
  get(key: string): Promise<CachedText | null>
  set(key: string, value: CachedText): Promise<void>
}

// 正文按页缓存，超过上限时删掉最久没写入的
const MAX_FILES = 800
const PRUNE_EVERY = 50

async function prune(dir: string): Promise<void> {
  const names = (await readdir(dir).catch(() => [])).filter((n) => n.endsWith('.json'))
  if (names.length <= MAX_FILES) return
  const stats = await Promise.all(
    names.map(async (name) => {
      const info = await stat(join(dir, name)).catch(() => null)
      return info ? { name, time: info.mtimeMs } : null
    })
  )
  const files = stats.filter((x): x is { name: string; time: number } => x !== null)
  if (files.length <= MAX_FILES) return
  files.sort((a, b) => a.time - b.time)
  await Promise.all(
    files.slice(0, files.length - MAX_FILES).map((f) => rm(join(dir, f.name), { force: true }))
  )
}

/** 文档缓存：每个键一个 JSON 文件（文件名为键的哈希），读不到或损坏时当作没有缓存。 */
export function createDocsCache(dir: string): DocsCache {
  const file = (key: string) => join(dir, `${createHash('sha1').update(key).digest('hex')}.json`)
  let writes = 0
  return {
    async get(key) {
      try {
        const raw = JSON.parse(await readFile(file(key), 'utf8')) as Partial<CachedText>
        if (typeof raw.text !== 'string') return null
        return { text: raw.text, lastModified: raw.lastModified ?? null }
      } catch {
        return null
      }
    },
    async set(key, value) {
      await writeAtomically(file(key), JSON.stringify(value))
      writes += 1
      if (writes % PRUNE_EVERY === 0) await prune(dir)
    }
  }
}
