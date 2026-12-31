/** 平台媒体上传的本机路径安全校验、逐段符号链接检查与有界文件读取。 */
import { lstat, open } from 'node:fs/promises'
import path from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'

export const MB = 1024 * 1024
export const BATCH_MAX_BYTES = 100 * MB
const READ_CHUNK_SIZE = 256 * 1024
const ABS_PATH_RE = /^(?:[A-Za-z]:[\\/]|\/)/

function hasControlChar(raw: string): boolean {
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i)
    if (code < 0x20 || code === 0x7f) return true
  }
  return false
}

export function isSafeAbsPath(raw: string): boolean {
  if (hasControlChar(raw)) return false
  if (raw.startsWith('\\\\') || raw.startsWith('//')) return false
  if (!ABS_PATH_RE.test(raw)) return false
  const colonStart = raw.startsWith('/') ? 0 : 2
  if (raw.indexOf(':', colonStart) !== -1) return false
  return !raw.split(/[\\/]+/).includes('..')
}

const formatLimit = (bytes: number): string => `${Math.round(bytes / MB)} MB`

export const unsafePathFail = (p: string, message: string) =>
  fail('invalid', message, { code: 'media_unsafe_path', params: { path: p } })

const tooLargeFail = (filePath: string, limit: string) =>
  fail('invalid', `文件超过 ${limit}：${filePath}`, { code: 'file_too_large', params: { limit } })

async function checkSegment(segPath: string): Promise<Result<Awaited<ReturnType<typeof lstat>>>> {
  try {
    const info = await lstat(segPath)
    return info.isSymbolicLink()
      ? unsafePathFail(segPath, `不允许使用符号链接：${segPath}`)
      : ok(info)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return fail('invalid', `找不到文件或目录：${segPath}`, {
        code: 'media_file_missing',
        params: { path: segPath }
      })
    }
    return unsafePathFail(segPath, `无法检查路径：${segPath}`)
  }
}

export async function assertNoSymlinkSegments(
  targetPath: string
): Promise<Result<Awaited<ReturnType<typeof lstat>>>> {
  if (!isSafeAbsPath(targetPath)) {
    return unsafePathFail(targetPath, `路径不合法或包含相对路径段：${targetPath}`)
  }
  const root = path.parse(targetPath).root
  const segments = targetPath
    .slice(root.length)
    .split(/[\\/]+/)
    .filter((s) => s.length > 0 && s !== '.')
  let cur = root
  let lastStat: Awaited<ReturnType<typeof lstat>> | null = null
  for (const seg of segments) {
    cur = path.join(cur, seg)
    if (cur === path.parse(cur).root) continue
    const checked = await checkSegment(cur)
    if (!isOk(checked)) return checked
    lastStat = checked.value
  }
  return lastStat ? ok(lastStat) : unsafePathFail(targetPath, `目标路径不能是根目录：${targetPath}`)
}

async function readBoundedChunks(
  handle: Awaited<ReturnType<typeof open>>,
  cap: number
): Promise<{ readonly total: number; readonly chunks: readonly Uint8Array[] }> {
  const chunks: Uint8Array[] = []
  let total = 0
  while (total <= cap) {
    const toRead = Math.min(READ_CHUNK_SIZE, cap + 1 - total)
    const buf = Buffer.allocUnsafe(toRead)
    const { bytesRead } = await handle.read(buf, 0, toRead, null)
    if (bytesRead === 0) break
    chunks.push(new Uint8Array(buf.buffer, buf.byteOffset, bytesRead))
    total += bytesRead
  }
  return { total, chunks }
}

function concatChunks(chunks: readonly Uint8Array[], total: number): Uint8Array {
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

async function readHandleBytes(
  handle: Awaited<ReturnType<typeof open>>,
  meta: {
    readonly size: number
    readonly filePath: string
    readonly maxBytes: number
    readonly remainingBatchBytes: number
  }
): Promise<Result<Uint8Array>> {
  const { size, filePath, maxBytes, remainingBatchBytes } = meta
  if (size <= 0) {
    return fail('invalid', `媒体文件内容为空：${filePath}`, {
      code: 'media_empty_file',
      params: { path: filePath }
    })
  }
  const limit = formatLimit(maxBytes)
  if (size > maxBytes) return tooLargeFail(filePath, limit)
  if (size > remainingBatchBytes) return tooLargeFail(filePath, formatLimit(BATCH_MAX_BYTES))
  const { total, chunks } = await readBoundedChunks(handle, Math.min(maxBytes, remainingBatchBytes))
  if (total > maxBytes) return tooLargeFail(filePath, limit)
  if (total > remainingBatchBytes) return tooLargeFail(filePath, formatLimit(BATCH_MAX_BYTES))
  return ok(concatChunks(chunks, total))
}

export async function readVerifiedFile(
  filePath: string,
  limits: { readonly maxBytes: number; readonly remainingBatchBytes: number }
): Promise<Result<Uint8Array>> {
  const lres = await assertNoSymlinkSegments(filePath)
  if (!isOk(lres)) return lres
  const linfo = lres.value
  if (!linfo.isFile()) {
    return fail('invalid', `目标路径不是普通文件：${filePath}`, {
      code: 'media_not_regular_file',
      params: { path: filePath }
    })
  }
  const handle = await open(filePath, 'r')
  try {
    const finfo = await handle.stat()
    if (!finfo.isFile()) {
      return fail('invalid', `目标路径不是普通文件：${filePath}`, {
        code: 'media_not_regular_file',
        params: { path: filePath }
      })
    }
    if (linfo.ino !== 0 && (finfo.dev !== linfo.dev || finfo.ino !== linfo.ino)) {
      return unsafePathFail(filePath, `文件在检查期间发生变化：${filePath}`)
    }
    return await readHandleBytes(handle, {
      size: finfo.size,
      filePath,
      maxBytes: limits.maxBytes,
      remainingBatchBytes: limits.remainingBatchBytes
    })
  } finally {
    await handle.close()
  }
}
