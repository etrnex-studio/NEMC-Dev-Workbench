/** 解压 zip（含 .mcaddon / .mcpack / .mcworld）：只支持存储与 deflate；拒绝加密、zip64、越出目录的路径与超出上限的内容。 */
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, open, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createInflateRaw } from 'node:zlib'
import { fail, isOk, ok, type FailureParams, type Result } from '@workbench/shared'

interface ZipLimits {
  readonly maxEntries: number
  /** 解压后的总字节数上限。 */
  readonly maxBytes: number
}

const DEFAULT_ZIP_LIMITS: ZipLimits = { maxEntries: 50_000, maxBytes: 2 * 1024 ** 3 }

/** 解压的额度：同一份额度可以用于多次解压（例如 .mcaddon 里再解压各个包），合计不超过上限。 */
export interface ZipBudget {
  readonly limits: ZipLimits
  /** 已解压的条目数与字节数。 */
  entries: number
  total: number
  /** 中止时在条目之间停下。 */
  readonly signal?: AbortSignal
}

export const zipBudget = (
  limits: ZipLimits = DEFAULT_ZIP_LIMITS,
  signal?: AbortSignal
): ZipBudget => ({ limits, entries: 0, total: 0, signal })

interface Entry {
  readonly name: string
  readonly method: number
  readonly compressedSize: number
  readonly localOffset: number
  readonly directory: boolean
}

const EOCD = 0x06054b50
const CENTRAL = 0x02014b50
const LOCAL = 0x04034b50
const MAX_COMMENT = 0xffff

const bad = (message: string, code = 'bad_archive', params?: FailureParams) =>
  fail('invalid', message, { code, ...(params ? { params } : {}) })

/** 名称：标记为 UTF-8 时按 UTF-8，否则先按 UTF-8 严格解码，失败再按 GBK（中文系统压缩的文件）。 */
function decodeName(bytes: Buffer, utf8: boolean): string {
  if (utf8) return bytes.toString('utf8')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('gbk').decode(bytes)
  }
}

/** 规范化条目路径；绝对路径、盘符、含 .. 的路径返回 null。 */
export function safeEntryPath(name: string): string | null {
  const path = name.replace(/\\/g, '/')
  if (path.startsWith('/') || /^[a-zA-Z]:/.test(path)) return null
  const parts = path.split('/').filter((p) => p && p !== '.')
  if (!parts.length || parts.some((p) => p === '..')) return null
  return parts.join('/')
}

async function readTail(file: string): Promise<{ buf: Buffer; size: number }> {
  const handle = await open(file, 'r')
  try {
    const size = (await handle.stat()).size
    const length = Math.min(size, 22 + MAX_COMMENT)
    const buf = Buffer.alloc(length)
    await handle.read(buf, 0, length, size - length)
    return { buf, size }
  } finally {
    await handle.close()
  }
}

async function readRange(file: string, start: number, length: number): Promise<Buffer> {
  const handle = await open(file, 'r')
  try {
    const buf = Buffer.alloc(length)
    await handle.read(buf, 0, length, start)
    return buf
  } finally {
    await handle.close()
  }
}

function parseCentral(buf: Buffer, count: number): Result<Entry[]> {
  const entries: Entry[] = []
  let p = 0
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== CENTRAL) return bad('压缩包目录损坏')
    const flags = buf.readUInt16LE(p + 8)
    if (flags & 1) return bad('不支持加密的压缩包', 'encrypted')
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const name = decodeName(buf.subarray(p + 46, p + 46 + nameLen), (flags & 0x800) !== 0)
    entries.push({
      name,
      method: buf.readUInt16LE(p + 10),
      compressedSize: buf.readUInt32LE(p + 20),
      localOffset: buf.readUInt32LE(p + 42),
      directory: name.endsWith('/') || name.endsWith('\\')
    })
    p += 46 + nameLen + extraLen + commentLen
  }
  return ok(entries)
}

/** 读取中央目录，列出条目。 */
async function listZip(file: string, budget: ZipBudget): Promise<Result<Entry[]>> {
  const { limits } = budget
  const { buf, size } = await readTail(file)
  const at = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (at < 0 || buf.readUInt32LE(at) !== EOCD) return bad('不是有效的 zip 压缩包')
  const count = buf.readUInt16LE(at + 10)
  const dirSize = buf.readUInt32LE(at + 12)
  const dirOffset = buf.readUInt32LE(at + 16)
  if (count === 0xffff || dirOffset === 0xffffffff) return bad('不支持 zip64 格式的压缩包', 'zip64')
  if (budget.entries + count > limits.maxEntries)
    return bad(`压缩包中的文件超过 ${limits.maxEntries} 个`, 'zip_too_many', {
      limit: limits.maxEntries
    })
  if (dirOffset + dirSize > size) return bad('压缩包不完整')
  return parseCentral(await readRange(file, dirOffset, dirSize), count)
}

/** 统计解压出的字节数，超过上限时中止。 */
function counter(state: { total: number }, max: number): Transform {
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      state.total += chunk.length
      if (state.total > max) callback(new Error('limit'))
      else callback(null, chunk)
    }
  })
}

async function extractEntry(
  file: string,
  entry: Entry,
  ctx: { dest: string; path: string; state: { total: number }; limits: ZipLimits }
): Promise<Result<null>> {
  if (entry.method !== 0 && entry.method !== 8)
    return bad(`不支持的压缩方式（${entry.method}）`, 'zip_method', { method: entry.method })
  const head = await readRange(file, entry.localOffset, 30)
  if (head.readUInt32LE(0) !== LOCAL) return bad('压缩包文件头损坏')
  const start = entry.localOffset + 30 + head.readUInt16LE(26) + head.readUInt16LE(28)
  const target = join(ctx.dest, ...ctx.path.split('/'))
  await mkdir(dirname(target), { recursive: true })
  if (entry.compressedSize === 0) {
    await writeFile(target, '', { flag: 'wx' })
    return ok(null)
  }
  const source = createReadStream(file, { start, end: start + entry.compressedSize - 1 })
  const sink = createWriteStream(target, { flags: 'wx' })
  const limit = counter(ctx.state, ctx.limits.maxBytes)
  try {
    if (entry.method === 8) await pipeline(source, createInflateRaw(), limit, sink)
    else await pipeline(source, limit, sink)
    return ok(null)
  } catch (error) {
    if ((error as Error).message === 'limit') {
      const limit = `${Math.round(ctx.limits.maxBytes / 1024 ** 2)} MB`
      return bad(`解压后超过 ${limit}`, 'zip_too_large', { limit })
    }
    const reason = (error as NodeJS.ErrnoException).code ?? 'io'
    return bad(`解压失败：${ctx.path}（${reason}）`, 'zip_extract_io', { path: ctx.path, reason })
  }
}

/** 解压到 dest（应为新建的空目录）；__MACOSX 等系统附带的目录跳过；额度里的 signal 中止时在条目之间停下。返回解压出的文件数。 */
export async function extractZip(
  file: string,
  dest: string,
  budget: ZipBudget = zipBudget()
): Promise<Result<number>> {
  if (
    !(await stat(file).then(
      (s) => s.isFile(),
      () => false
    ))
  )
    return bad('找不到压缩包', 'zip_missing')
  const listed = await listZip(file, budget)
  if (!isOk(listed)) return listed
  budget.entries += listed.value.length
  const { limits } = budget
  const state = budget
  let files = 0
  for (const entry of listed.value) {
    if (budget.signal?.aborted) return bad('已取消解压', 'zip_cancelled')
    const path = safeEntryPath(entry.name)
    if (path === null)
      return bad(`压缩包中有不安全的路径：${entry.name}`, 'zip_unsafe_path', { name: entry.name })
    if (path.startsWith('__MACOSX/')) continue
    if (entry.directory) {
      await mkdir(join(dest, ...path.split('/')), { recursive: true })
      continue
    }
    const done = await extractEntry(file, entry, { dest, path, state, limits })
    if (!isOk(done)) return done
    files += 1
  }
  return ok(files)
}
