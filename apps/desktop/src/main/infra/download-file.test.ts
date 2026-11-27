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
})
