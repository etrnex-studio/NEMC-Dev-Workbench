/** 下载公开文件到本地：不带 Cookie，流式写入并计算 SHA256，有大小上限；先写 .part，校验通过后改名。 */
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fail, ok, type Result, isOk } from '@workbench/shared'

type FetchLike = (url: string, signal?: AbortSignal) => Promise<Response>

interface DownloadRequest {
  readonly url: string
  readonly dest: string
  /** 小写十六进制；下载内容不符时删除文件并失败。 */
  readonly sha256: string
  readonly maxBytes: number
  readonly onProgress?: (received: number, total: number) => void
  readonly signal?: AbortSignal
}

export type FileDownloader = (request: DownloadRequest) => Promise<Result<{ size: number }>>

/** 进度回调最小间隔：防止高速下载时每个流分片都向渲染进程发 IPC。 */
const PROGRESS_INTERVAL_MS = 100

const tooLarge = (maxBytes: number): Result<never> => {
  const limit = `${Math.round(maxBytes / 1024 ** 2)} MB`
  return fail('invalid', `文件超过 ${limit}`, { code: 'download_too_large', params: { limit } })
}

async function writeBody(
  res: Response,
  request: DownloadRequest,
  target: { readonly part: string; readonly now: () => number }
): Promise<Result<{ size: number; sha256: string }>> {
  const total = Number(res.headers.get('content-length')) || 0
  if (total > request.maxBytes) return tooLarge(request.maxBytes)
  const hash = createHash('sha256')
  const out = createWriteStream(target.part)
  const reader = res.body?.getReader()
  let received = 0
  let lastReportAt = 0
  let lastReported = -1
  const emit = (force = false): void => {
    if (!request.onProgress || received === lastReported) return
    const t = target.now()
    if (!force && lastReportAt > 0 && t - lastReportAt < PROGRESS_INTERVAL_MS) return
    lastReportAt = t
    lastReported = received
    request.onProgress(received, total)
  }
  try {
    for (let chunk = await reader?.read(); chunk && !chunk.done; chunk = await reader?.read()) {
      received += chunk.value.byteLength
      if (received > request.maxBytes) {
        await reader?.cancel()
        return tooLarge(request.maxBytes)
      }
      hash.update(chunk.value)
      if (!out.write(chunk.value)) await new Promise<void>((r) => out.once('drain', () => r()))
      emit()
    }
    emit(true)
  } finally {
    await new Promise((r) => out.end(r))
  }
  return ok({ size: received, sha256: hash.digest('hex') })
}

export function createFileDownloader(
  fetchImpl: FetchLike,
  now: () => number = Date.now
): FileDownloader {
  return async (request) => {
    const part = `${request.dest}.part`
    await mkdir(dirname(request.dest), { recursive: true })
    try {
      const res = await fetchImpl(request.url, request.signal)
      if (!res.ok) {
        return fail('unknown', `下载失败（HTTP ${res.status}）`, {
          code: 'download_http',
          params: { status: res.status }
        })
      }
      const written = await writeBody(res, request, { part, now })
      if (!isOk(written)) return written
      if (written.value.sha256 !== request.sha256.toLowerCase()) {
        return fail('invalid', '下载的文件校验不符', { code: 'digest_mismatch' })
      }
      await rename(part, request.dest)
      return ok({ size: written.value.size })
    } catch (error) {
      const reason = (error as Error).message
      return fail('unknown', `下载失败：${reason}`, { code: 'download_failed', params: { reason } })
    } finally {
      await rm(part, { force: true })
    }
  }
}
