import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { ZodType } from 'zod'
import type { Logger } from './logger'

/**
 * 单个 JSON 文件的持久化。写入先落临时文件再改名，避免中途崩溃留下半个文件；
 * 同一文件的写入排队进行，目标文件正被读取或扫描时稍等重试（Windows 上此时改名会失败）。
 */
export interface JsonStore<T> {
  read(): Promise<T>
  write(value: T): Promise<void>
  /** 读出、修改再写回，与同一文件的其他写入排在同一条队列里，并发修改不会互相覆盖。 */
  update(change: (value: T) => T): Promise<void>
}

export interface JsonStoreOptions<T> {
  file: string
  schema: ZodType<T>
  defaults: () => T
  logger: Logger
}

/** Windows 上目标文件被其他句柄打开时改名报这些错误，通常很快就会放开。 */
const BUSY_CODES = new Set(['EPERM', 'EACCES', 'EBUSY'])
const RETRY_MS = [10, 20, 40, 80, 160, 320, 640]

/** 按规范化路径排队：Windows 上大小写不同写法共用同一条队列。 */
const queues = new Map<string, Promise<unknown>>()
let tempSerial = 0

function queueKey(file: string): string {
  const abs = resolve(file)
  return process.platform === 'win32' ? abs.toLowerCase() : abs
}

function enqueue<R>(file: string, task: () => Promise<R>): Promise<R> {
  const key = queueKey(file)
  const next = (queues.get(key) ?? Promise.resolve()).then(task)
  const tail = next.catch(() => undefined)
  queues.set(key, tail)
  void tail.then(() => queues.get(key) === tail && queues.delete(key))
  return next
}

async function retryBusy<R>(action: () => Promise<R>): Promise<R> {
  for (const wait of [...RETRY_MS, -1]) {
    try {
      return await action()
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? ''
      if (wait < 0 || !BUSY_CODES.has(code)) throw error
      await new Promise((resolve) => setTimeout(resolve, wait))
    }
  }
  throw new Error('unreachable')
}

const renameRetrying = (from: string, to: string): Promise<void> =>
  retryBusy(() => rename(from, to))

const readRetrying = (file: string): Promise<string> => retryBusy(() => readFile(file, 'utf8'))

/** 先写临时文件再改名，读者不会看到写了一半的内容；其他模块写别的程序的配置文件时也用它。 */
export async function writeAtomically(
  file: string,
  text: string,
  opts?: { readonly mode?: number }
): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}-${++tempSerial}.tmp`
  await writeFile(
    temp,
    text,
    opts?.mode !== undefined ? { encoding: 'utf8', mode: opts.mode } : 'utf8'
  )
  try {
    await renameRetrying(temp, file)
  } catch (error) {
    await rm(temp, { force: true })
    throw error
  }
}

export function createJsonStore<T>({
  file,
  schema,
  defaults,
  logger
}: JsonStoreOptions<T>): JsonStore<T> {
  const save = (value: T) => writeAtomically(file, `${JSON.stringify(value, null, 2)}\n`)
  const readDirect = async (): Promise<T> => {
    let raw: string
    try {
      raw = await readRetrying(file)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return defaults()
      logger.error('json-store', `读取失败，中止操作以保留原文件：${file}（${String(error)}）`)
      throw error
    }
    try {
      const parsed = schema.safeParse(JSON.parse(raw))
      if (parsed.success) return parsed.data
    } catch {
      // JSON 损坏时与校验失败同样处理：保留原文件备份，使用默认值。
    }
    logger.warn('json-store', `文件内容无效，已备份并使用默认值：${file}`)
    await rename(file, `${file}.invalid-${Date.now()}`).catch(() => undefined)
    return defaults()
  }
  const store: JsonStore<T> = {
    async read() {
      const pending = queues.get(queueKey(file))
      if (pending) await pending
      return readDirect()
    },
    write: (value) => enqueue(file, () => save(value)),
    update: (change) => enqueue(file, async () => save(change(await readDirect())))
  }
  return store
}

/** 只在内存里的实现：不落盘（测试，以及不需要持久化的场合）。 */
export function createMemoryStore<T>(initial: T): JsonStore<T> {
  let value = initial
  return {
    read: async () => value,
    write: async (next) => void (value = next),
    update: async (change) => void (value = change(value))
  }
}
