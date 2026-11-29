/** 测试日志：内存里保留最近若干行供日志窗口读取，同时原样追加到存档目录下的日志文件。 */
import { createWriteStream, type WriteStream } from 'node:fs'
import { mkdir, open, readdir, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { LogHistoryEntry, LogLine } from '../../../../shared/dto/logs'
import { levelOf } from '../../../../shared/log-level'
import { stampOf, startedAtOf } from '../testing.ids'

/** 内存里每个来源保留的行数；更早的只在日志文件里。 */
const KEEP_LINES = 20_000
/** 一次读取最多返回的行数。 */
const READ_LIMIT = 5000
/** 每个存档保留最近几次运行的日志。 */
const KEEP_FILES = 20
/** 读取历史日志时最多读取的字节数（超出时只读末尾）。 */
const HISTORY_BYTES = 16 * 1024 * 1024

export interface LogBuffer {
  append(texts: readonly string[], at: number): LogLine[]
  read(since: number): { lines: LogLine[]; next: number; dropped: number }
  readonly stats: () => { count: number; errors: number }
}

export function createLogBuffer(): LogBuffer {
  let lines: LogLine[] = []
  let next = 1
  let errors = 0
  return {
    append(texts, at) {
      const added = texts.map((text) => ({ seq: next++, text, at }))
      errors += added.filter((l) => levelOf(l.text) === 'error').length
      lines = lines.concat(added)
      if (lines.length > KEEP_LINES) lines = lines.slice(lines.length - KEEP_LINES)
      return added
    },
    read(since) {
      const first = lines[0]?.seq ?? next
      const from = lines.findIndex((l) => l.seq > since)
      const slice = from < 0 ? [] : lines.slice(from, from + READ_LIMIT)
      return {
        lines: slice,
        next: slice.at(-1)?.seq ?? Math.max(since, first - 1),
        dropped: Math.max(0, first - since - 1)
      }
    },
    stats: () => ({ count: next - 1, errors })
  }
}

export interface LogWriter {
  write(lines: readonly LogLine[]): void
  close(): Promise<void>
}

/** 打开本次运行的日志文件，并删除这个存档更早的日志（保留最近 KEEP_FILES 个）。 */
export async function openLogWriter(dir: string, startedAt: number): Promise<LogWriter> {
  await mkdir(dir, { recursive: true })
  const names = (await readdir(dir).catch(() => [])).filter((n) => n.endsWith('.log')).sort()
  for (const old of names.slice(0, Math.max(0, names.length - KEEP_FILES + 1))) {
    await rm(join(dir, old), { force: true })
  }
  const stream: WriteStream = createWriteStream(join(dir, `${stampOf(startedAt)}.log`), {
    flags: 'a'
  })
  let broken = false
  stream.on('error', () => {
    broken = true
  })
  return {
    write: (lines) => {
      if (broken || stream.writableEnded || stream.destroyed) return
      stream.write(lines.map((l) => `${l.text}\n`).join(''))
    },
    close: () =>
      broken || stream.writableEnded || stream.destroyed
        ? Promise.resolve()
        : new Promise((resolve) => {
            stream.once('error', () => resolve())
            stream.end(resolve)
          })
  }
}

/** 一个项目各存档的历史日志，新的在前；logsOf 给出存档的日志目录。 */
export async function listHistory(
  saves: readonly { id: string; name: string }[],
  logsOf: (saveId: string) => string
): Promise<LogHistoryEntry[]> {
  const entries: LogHistoryEntry[] = []
  for (const save of saves) {
    const dir = logsOf(save.id)
    for (const name of (await readdir(dir).catch(() => [])).filter((n) => n.endsWith('.log'))) {
      const size = (await stat(join(dir, name)).catch(() => null))?.size ?? 0
      const startedAt = startedAtOf(name)
      entries.push({
        file: `${save.id}/${name}`,
        saveId: save.id,
        saveName: save.name,
        startedAt,
        size
      })
    }
  }
  return entries.sort((a, b) => b.startedAt - a.startedAt)
}

/** 读取历史日志的文本行；文件过大时只读末尾，第一行可能不完整，丢弃。 */
export async function readHistory(file: string): Promise<string[]> {
  const handle = await open(file, 'r')
  try {
    const { size } = await handle.stat()
    const start = Math.max(0, size - HISTORY_BYTES)
    const buffer = Buffer.alloc(size - start)
    await handle.read(buffer, 0, buffer.length, start)
    const lines = buffer.toString('utf8').split(/\r?\n/)
    if (start > 0) lines.shift()
    if (lines.at(-1) === '') lines.pop()
    return lines
  } finally {
    await handle.close()
  }
}
