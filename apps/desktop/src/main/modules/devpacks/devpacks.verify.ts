/** 完整性校验：逐个计算 MD5 与清单比对，推送进度，可以取消；同一时间只进行一个。 */
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { fail, ok, type Result } from '@workbench/shared'
import type { DevPackVerifyProgress, DevPackVerifyResult } from '../../../shared/dto/devpacks'
import { isFile } from '../../infra/fs-probe'
import { readManifest, runPool, type ManifestEntry } from './devpacks.manifest'

// 读文件为主，少量并发即可占满磁盘
const HASH_LIMIT = 4
const REPORT_EVERY = 100
const REPORT_MS = 250
const LIST_LIMIT = 50

type Publish = (progress: DevPackVerifyProgress) => void
type EntryState = 'ok' | 'missing' | 'mismatched' | 'cancelled'

interface Job {
  cancelled: boolean
}

export interface Verifier {
  run(dir: string): Promise<Result<DevPackVerifyResult>>
  cancel(): void
}

/** 取消时返回 null。 */
async function md5Of(file: string, job: Job): Promise<string | null> {
  const hash = createHash('md5')
  for await (const chunk of createReadStream(file)) {
    if (job.cancelled) return null
    hash.update(chunk as Buffer)
  }
  return hash.digest('hex')
}

async function checkEntry(entry: ManifestEntry, job: Job): Promise<EntryState> {
  if (!entry.file || !(await isFile(entry.file))) return 'missing'
  // 读取失败（被占用、无权限）时无法确认内容，按不一致计
  const actual = await md5Of(entry.file, job).catch(() => '')
  if (actual === null) return 'cancelled'
  return actual === entry.md5 ? 'ok' : 'mismatched'
}

/** 每 REPORT_EVERY 个文件或 REPORT_MS 毫秒推送一次，最后一个文件必推送。 */
function throttled(publish: Publish, base: { path: string; total: number }) {
  let lastDone = 0
  let lastAt = Date.now()
  return (done: number): void => {
    const due = done - lastDone >= REPORT_EVERY || Date.now() - lastAt >= REPORT_MS
    if (!due && done < base.total) return
    lastDone = done
    lastAt = Date.now()
    publish({ ...base, done })
  }
}

async function verifyDir(
  dir: string,
  job: Job,
  publish: Publish
): Promise<Result<DevPackVerifyResult>> {
  const entries = await readManifest(dir)
  if (!entries) return fail('invalid', '没有可用的文件清单', { code: 'no_manifest' })
  const total = entries.length
  const lists = { mismatched: [] as string[], missing: [] as string[] }
  const report = throttled(publish, { path: dir, total })
  let done = 0
  publish({ path: dir, done, total })
  await runPool(entries, { limit: HASH_LIMIT, stop: () => job.cancelled }, async (entry) => {
    const state = await checkEntry(entry, job)
    if (state === 'cancelled') return
    if (state !== 'ok' && lists[state].length < LIST_LIMIT) lists[state].push(entry.key)
    report(++done)
  })
  return ok({ path: dir, total, ...lists, cancelled: job.cancelled })
}

export function createVerifier(publish: Publish): Verifier {
  let running: Job | null = null
  return {
    async run(dir) {
      if (running) return fail('invalid', '已有完整性校验在进行', { code: 'verify_running' })
      const job: Job = { cancelled: false }
      running = job
      try {
        return await verifyDir(dir, job, publish)
      } finally {
        running = null
      }
    },
    cancel() {
      if (running) running.cancelled = true
    }
  }
}
