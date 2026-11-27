import { appendFile, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushRest, newTail, readNewLines } from './logs.tail'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'nw-tail-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

describe('追读会话日志', () => {
  it('只交出完整的行；多字节字符跨两次读取也不乱码', async () => {
    const file = join(dir, 's.log')
    const bytes = Buffer.from('第一行\n第二', 'utf8')
    await writeFile(file, bytes.subarray(0, bytes.length - 1))
    const tail = newTail()
    expect(await readNewLines(file, tail)).toEqual(['第一行'])
    await writeFile(file, Buffer.concat([bytes, Buffer.from('行\n', 'utf8')]))
    expect(await readNewLines(file, tail)).toEqual(['第二行'])
  })

  it('文件被改名为 .1 并新开时，先读完旧文件剩下的部分', async () => {
    const file = join(dir, 's.log')
    await writeFile(file, 'a\n')
    const tail = newTail()
    expect(await readNewLines(file, tail)).toEqual(['a'])
    await appendFile(file, 'b\n')
    await rename(file, `${file}.1`)
    await writeFile(file, 'c\nhalf')
    expect(await readNewLines(file, tail)).toEqual(['b', 'c'])
    expect(flushRest(tail)).toEqual(['half'])
  })

  it('一直没有换行的输出超过上限时先当作一行交出', async () => {
    const file = join(dir, 's.log')
    await writeFile(file, 'x'.repeat(1536 * 1024))
    const tail = newTail()
    expect(await readNewLines(file, tail)).toEqual([])
    const lines = await readNewLines(file, tail)
    expect(lines).toHaveLength(1)
    expect(lines[0]?.length).toBe(1536 * 1024)
    expect(flushRest(tail)).toEqual([])
  })
})
