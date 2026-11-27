/** 写 zip：存储或 deflate（取较小者），名称按 UTF-8 标记；包含空目录条目。不支持 zip64，超出上限时拒绝。 */
import { open, readFile, type FileHandle } from 'node:fs/promises'
import { promisify } from 'node:util'
import { crc32, deflateRaw } from 'node:zlib'

/** 在线程池里压缩，大文件不卡住主进程。 */
const deflate = promisify(deflateRaw)

export interface ZipEntry {
  /** 压缩包内的路径，正斜杠分隔；目录以 / 结尾。 */
  readonly name: string
  /** 文件内容：本机路径或已经在内存中的字节；目录没有内容。 */
  readonly source?: string
  readonly data?: Uint8Array
  readonly modified: Date
}

const MAX_ENTRIES = 0xffff
const MAX_OFFSET = 0xffffffff
const UTF8_FLAG = 0x0800
const DIR_ATTR = 0x10

interface Central {
  readonly name: Buffer
  readonly crc: number
  readonly method: number
  readonly compressed: number
  readonly size: number
  readonly offset: number
  readonly time: number
  readonly date: number
  readonly directory: boolean
}

/** MS-DOS 日期与时间（本地时间，最早 1980 年）。 */
function dosTime(at: Date): { time: number; date: number } {
  const year = Math.max(1980, at.getFullYear())
  return {
    time: (at.getHours() << 11) | (at.getMinutes() << 5) | Math.floor(at.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate()
  }
}

function localHeader(c: Central): Buffer {
  const head = Buffer.alloc(30)
  head.writeUInt32LE(0x04034b50, 0)
  head.writeUInt16LE(20, 4)
  head.writeUInt16LE(UTF8_FLAG, 6)
  head.writeUInt16LE(c.method, 8)
  head.writeUInt16LE(c.time, 10)
  head.writeUInt16LE(c.date, 12)
  head.writeUInt32LE(c.crc, 14)
  head.writeUInt32LE(c.compressed, 18)
  head.writeUInt32LE(c.size, 22)
  head.writeUInt16LE(c.name.length, 26)
  return Buffer.concat([head, c.name])
}

function centralHeader(c: Central): Buffer {
  const head = Buffer.alloc(46)
  head.writeUInt32LE(0x02014b50, 0)
  head.writeUInt16LE(20, 4)
  head.writeUInt16LE(20, 6)
  head.writeUInt16LE(UTF8_FLAG, 8)
  head.writeUInt16LE(c.method, 10)
  head.writeUInt16LE(c.time, 12)
  head.writeUInt16LE(c.date, 14)
  head.writeUInt32LE(c.crc, 16)
  head.writeUInt32LE(c.compressed, 20)
  head.writeUInt32LE(c.size, 24)
  head.writeUInt16LE(c.name.length, 28)
  head.writeUInt32LE(c.directory ? DIR_ATTR : 0, 38)
  head.writeUInt32LE(c.offset, 42)
  return Buffer.concat([head, c.name])
}

function endRecord(count: number, size: number, offset: number): Buffer {
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(count, 8)
  end.writeUInt16LE(count, 10)
  end.writeUInt32LE(size, 12)
  end.writeUInt32LE(offset, 16)
  return end
}

async function contentOf(entry: ZipEntry): Promise<Uint8Array> {
  if (entry.data) return entry.data
  return entry.source ? readFile(entry.source) : new Uint8Array()
}

async function writeEntry(file: FileHandle, entry: ZipEntry, offset: number): Promise<Central> {
  const directory = entry.name.endsWith('/')
  const raw = directory ? new Uint8Array() : await contentOf(entry)
  const packed = raw.length ? await deflate(raw, { level: 6 }) : new Uint8Array()
  const store = !raw.length || packed.length >= raw.length
  const body = store ? raw : packed
  const central: Central = {
    name: Buffer.from(entry.name, 'utf8'),
    crc: raw.length ? crc32(raw) >>> 0 : 0,
    method: store ? 0 : 8,
    compressed: body.length,
    size: raw.length,
    offset,
    directory,
    ...dosTime(entry.modified)
  }
  if (offset + body.length > MAX_OFFSET) throw new RangeError('压缩包超过 4 GB')
  await file.write(localHeader(central))
  await file.write(body)
  return central
}

/** 中止写入时抛出的错误。 */
export class ZipAborted extends Error {}

/** 按顺序写入全部条目，signal 中止时在条目之间停下（抛出 ZipAborted）；失败时由调用方删除不完整的文件。 */
export async function writeZip(
  target: string,
  entries: readonly ZipEntry[],
  signal?: AbortSignal
): Promise<number> {
  if (entries.length > MAX_ENTRIES) throw new RangeError(`条目超过 ${MAX_ENTRIES} 个`)
  const file = await open(target, 'w')
  try {
    let offset = 0
    const written: Central[] = []
    for (const entry of entries) {
      if (signal?.aborted) throw new ZipAborted('aborted')
      const central = await writeEntry(file, entry, offset)
      written.push(central)
      offset += 30 + central.name.length + central.compressed
    }
    const directory = Buffer.concat(written.map(centralHeader))
    await file.write(directory)
    await file.write(endRecord(written.length, directory.length, offset))
    return offset + directory.length + 22
  } finally {
    await file.close()
  }
}
