import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createFileDownloader } from './download-file'

let dir: string
const body = Buffer.from('mcdk release bytes')
const digest = createHash('sha256').update(body).digest('hex')
const serve = () => createFileDownloader(async () => new Response(body))

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'nw-dl-'))
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('下载文件', () => {
  it('校验通过后写入目标，并报告进度', async () => {
    const dest = join(dir, 'a.zip')
    const seen: number[] = []
    const done = await serve()({
      url: 'https://example.test/a.zip',
      dest,
      sha256: digest,
      maxBytes: 1024,
      onProgress: (received) => seen.push(received)
    })
    expect(done.kind).toBe('ok')
    expect(await readFile(dest)).toEqual(body)
    expect(seen.at(-1)).toBe(body.length)
  })

  it('摘要不符或超过上限时失败，不留下文件', async () => {
    const dest = join(dir, 'b.zip')
    const wrong = await serve()({ url: 'u', dest, sha256: '00', maxBytes: 1024 })
    expect(wrong.kind === 'ok' ? '' : wrong.code).toBe('digest_mismatch')
    const big = await serve()({ url: 'u', dest, sha256: digest, maxBytes: 4 })
    expect(big.kind === 'ok' ? '' : big.code).toBe('download_too_large')
    await expect(stat(dest)).rejects.toThrow()
    await expect(stat(`${dest}.part`)).rejects.toThrow()
  })

  it('高频分片下载对进度回调做节流，且始终补发最终完成字节数', async () => {
    const chunk = Buffer.from('abcd')
    const chunks = Array.from({ length: 20 }, () => chunk)
    const full = Buffer.concat(chunks)
    const fullDigest = createHash('sha256').update(full).digest('hex')
    let now = 1000
    const downloader = createFileDownloader(
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              for (const c of chunks) controller.enqueue(c)
              controller.close()
            }
          }),
          { headers: { 'content-length': String(full.length) } }
        ),
      () => {
        now += 1
        return now
      }
    )
    const dest = join(dir, 'throttled.zip')
    const seen: number[] = []
    const res = await downloader({
      url: 'https://example.test/throttled.zip',
      dest,
      sha256: fullDigest,
      maxBytes: 1024,
      onProgress: (received) => seen.push(received)
    })
    expect(res.kind).toBe('ok')
    expect(seen.length).toBeLessThanOrEqual(2)
    expect(seen.at(-1)).toBe(full.length)
  })

  it('外部 AbortSignal 中止下载并清理 .part 临时文件', async () => {
    const ac = new AbortController()
    const downloader = createFileDownloader((_url, signal) => {
      if (signal?.aborted) return Promise.reject(new Error('aborted'))
      return new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('aborted')))
      })
    })
    const dest = join(dir, 'cancelled.zip')
    const pending = downloader({
      url: 'https://example.test/slow.zip',
      dest,
      sha256: digest,
      maxBytes: 1024,
      signal: ac.signal
    })
    ac.abort()
    const res = await pending
    expect(res.kind).toBe('unknown')
    await expect(stat(`${dest}.part`)).rejects.toThrow()
  })
})
