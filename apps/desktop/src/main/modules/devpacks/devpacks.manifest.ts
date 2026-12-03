/** 版本目录中的清单 patch.json：读取 md5 表、检查清单中的文件是否存在。 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { runPool } from '@workbench/shared'
import { scanMd5ObjectEntries } from './devpacks.manifest-scan'

export const MANIFEST = 'patch.json'
export const EXECUTABLE = 'Minecraft.Windows.exe'

const IS_WIN = process.platform === 'win32'

export interface ManifestEntry {
  /** 清单中的原始相对路径。 */
  readonly key: string
  /** 版本目录下的绝对路径；越出版本目录的条目为 null。 */
  readonly file: string | null
  readonly md5: string
}

export interface Md5TableFingerprint {
  readonly count: number
  readonly xor1: number
  readonly xor2: number
  readonly sum1: number
  readonly sum2: number
}

export interface ManifestInspection {
  readonly fileCount: number
  readonly missing: number
  readonly fingerprint: Md5TableFingerprint
}

function normalizeRelParts(key: string): string[] | null {
  const parts = key.split(/[\\/]+/).filter((p) => p !== '' && p !== '.')
  if (parts.length === 0 || parts.some((p) => p === '..' || p.includes(':'))) return null
  return parts
}

/** 清单路径的斜杠方向不定；含 .. 或盘符的条目不在版本目录内，不读取。 */
function resolveEntry(dir: string, key: string): string | null {
  const parts = normalizeRelParts(key)
  return parts ? join(dir, ...parts) : null
}

function normalizeLookupKey(rel: string): string {
  const slash = rel.replaceAll('\\', '/')
  return IS_WIN ? slash.toLowerCase() : slash
}

function createFingerprintAcc() {
  let count = 0
  let xor1 = 0
  let xor2 = 0
  let sum1 = 0
  let sum2 = 0
  return {
    add(key: string, val: string | null): void {
      count += 1
      let h1 = 0x811c9dc5 | 0
      let h2 = 0x9e3779b9 | 0
      for (let i = 0; i < key.length; i += 1) {
        const c = key.charCodeAt(i)
        h1 = Math.imul(h1 ^ c, 16777619)
        h2 = Math.imul(h2 ^ c, 2246822519)
      }
      const v = val === null ? '\0' : val
      h1 = Math.imul(h1 ^ 0xff, 16777619)
      h2 = Math.imul(h2 ^ 0xff, 2246822519)
      for (let i = 0; i < v.length; i += 1) {
        const c = v.charCodeAt(i)
        h1 = Math.imul(h1 ^ c, 16777619)
        h2 = Math.imul(h2 ^ c, 2246822519)
      }
      xor1 = (xor1 ^ h1) >>> 0
      xor2 = (xor2 ^ h2) >>> 0
      sum1 = (sum1 + (h1 >>> 0)) >>> 0
      sum2 = (sum2 + (h2 >>> 0)) >>> 0
    },
    finish: (): Md5TableFingerprint => ({ count, xor1, xor2, sum1, sum2 })
  }
}

/** 流式计算清单 md5 表的 128-bit 顺序无关指纹，零大对象分配。 */
export function fingerprintManifestText(text: string): Md5TableFingerprint | null {
  const acc = createFingerprintAcc()
  const ok = scanMd5ObjectEntries(text, (key, val) => acc.add(key, val))
  return ok ? acc.finish() : null
}

/** 解析 patch.json 的文本（允许 BOM）；没有 md5 表时为 null。 */
export function parseManifest(text: string, dir: string): ManifestEntry[] | null {
  const out: ManifestEntry[] = []
  const ok = scanMd5ObjectEntries(text, (key, val) => {
    if (val !== null) out.push({ key, file: resolveEntry(dir, key), md5: val.toLowerCase() })
  })
  return ok ? out : null
}

/** 读取版本目录的清单；文件不存在或无法读取时为 null。 */
export async function readManifest(dir: string): Promise<ManifestEntry[] | null> {
  const text = await readFile(join(dir, MANIFEST), 'utf8').catch(() => null)
  return text === null ? null : parseManifest(text, dir)
}

/** 一次递归枚举目录内相对路径，不构造数万个 Dirent 对象也不发起逐文件 stat。 */
async function collectExistingPaths(dir: string): Promise<Set<string>> {
  const names = await readdir(dir, { recursive: true }).catch(() => [] as string[])
  const existing = new Set<string>()
  for (const rel of names) existing.add(normalizeLookupKey(rel))
  return existing
}

/** 轻量巡检清单：流式扫描 patch.json 一次统计缺失数与紧凑指纹，避免 JSON.parse 3 万键大字典。 */
export async function inspectManifest(dir: string): Promise<ManifestInspection | null> {
  const text = await readFile(join(dir, MANIFEST), 'utf8').catch(() => null)
  if (text === null) return null
  const existing = await collectExistingPaths(dir)
  const acc = createFingerprintAcc()
  let fileCount = 0
  let missing = 0
  const ok = scanMd5ObjectEntries(text, (key, val) => {
    acc.add(key, val)
    if (val === null) return
    fileCount += 1
    const parts = normalizeRelParts(key)
    if (!parts || !existing.has(normalizeLookupKey(parts.join('/')))) missing += 1
  })
  return ok ? { fileCount, missing, fingerprint: acc.finish() } : null
}

export { runPool }
