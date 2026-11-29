/**
 * 追读 MCDK 的会话日志（<项目>/.mcdev/sessions/<会话>.log）：它是游戏的全部输出。
 * mcdk logs 只返回未分类的普通行（模组的 [INFO][Developer]、错误、警告等都不在其中），不能用来看日志。
 */
import { open, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { McdkTargetPort } from '../testing.ports'

export interface TailState {
  /** 正在读的文件（文件系统的编号）；变了说明 MCDK 已轮换文件。 */
  ino: bigint | null
  /** 已读到的字节位置。 */
  offset: number
  /** 还没遇到换行的半行（字节，避免截断多字节字符）。 */
  rest: Buffer
}

export const newTail = (): TailState => ({ ino: null, offset: 0, rest: Buffer.alloc(0) })

export const sessionLogOf = (t: McdkTargetPort): string =>
  join(t.project, '.mcdev', 'sessions', `${t.session}.log`)

/** 每次最多读这么多，读不完下次继续。 */
const CHUNK = 1024 * 1024
/** 一直没有换行的输出攒到这么长就先当作一行交出去，不无限占用内存。 */
const MAX_REST = 1024 * 1024
/** 轮换后的 .1 里最多补读这么多（MCDK 在 8 MB 时轮换）。 */
const ROTATED_MAX = 16 * 1024 * 1024

const statOf = (file: string) => stat(file, { bigint: true }).catch(() => null)

async function readRange(file: string, from: number, to: number): Promise<Buffer> {
  const handle = await open(file, 'r')
  try {
    const buffer = Buffer.alloc(to - from)
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, from)
    return buffer.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
}

function completeLines(bytes: Buffer, state: TailState): string[] {
  const last = bytes.lastIndexOf(0x0a)
  if (last < 0) {
    state.rest = bytes
    return bytes.length > MAX_REST ? flushRest(state) : []
  }
  state.rest = Buffer.from(bytes.subarray(last + 1))
  return bytes
    .subarray(0, last)
    .toString('utf8')
    .split('\n')
    .map((line) => line.replace(/\r$/, ''))
}

/** 读出新的完整行。文件换了（或变小）说明 MCDK 已把它改名为 .1 并新开文件：先读完 .1 里剩下的部分。 */
export async function readNewLines(file: string, state: TailState): Promise<string[]> {
  const info = await statOf(file)
  if (!info) return []
  const size = Number(info.size)
  const parts: Buffer[] = [state.rest]
  const switched = state.ino !== null && info.ino !== state.ino
  if (switched || size < state.offset) {
    const rotated = `${file}.1`
    const old = Number((await statOf(rotated))?.size ?? 0n)
    const until = Math.min(old, state.offset + ROTATED_MAX)
    if (until > state.offset) parts.push(await readRange(rotated, state.offset, until))
    state.offset = 0
  }
  state.ino = info.ino
  const end = Math.min(size, state.offset + CHUNK)
  if (end > state.offset) {
    parts.push(await readRange(file, state.offset, end))
    state.offset = end
  }
  return completeLines(Buffer.concat(parts), state)
}

/** 结束时把最后不带换行的半行也交出去。 */
export function flushRest(state: TailState): string[] {
  const text = state.rest.toString('utf8').replace(/\r$/, '')
  state.rest = Buffer.alloc(0)
  return text ? [text] : []
}
