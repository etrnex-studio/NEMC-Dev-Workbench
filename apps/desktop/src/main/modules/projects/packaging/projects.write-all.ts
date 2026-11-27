/**
 * 一组文件一起写入：先全部写到同目录的临时文件，都写成后再逐个改名；改名中途失败时把已经替换的文件恢复原样。
 * 用于重新生成 UUID 这类“全部改或都不改”的修改。
 */
import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { fail, ok, type Result } from '@workbench/shared'

export interface PlannedWrite {
  readonly file: string
  readonly text: string
}

const failed = (stage: 'stage' | 'commit', error: unknown): Result<never> => {
  const reason = (error as NodeJS.ErrnoException).code ?? 'io'
  return fail('internal', `文件没能写入（${reason}），没有做任何修改`, {
    code: 'write_all_failed',
    params: { reason, stage }
  })
}

export async function writeAll(writes: readonly PlannedWrite[]): Promise<Result<null>> {
  const tag = randomUUID().slice(0, 8)
  const temps = writes.map((w) => `${w.file}.${tag}.tmp`)
  const before = await Promise.all(writes.map((w) => readFile(w.file, 'utf8').catch(() => null)))
  try {
    for (const [i, w] of writes.entries()) await writeFile(temps[i] ?? '', w.text, 'utf8')
  } catch (error) {
    await Promise.all(temps.map((t) => rm(t, { force: true })))
    return failed('stage', error)
  }
  let done = 0
  try {
    for (const [i, w] of writes.entries()) {
      await rename(temps[i] ?? '', w.file)
      done += 1
    }
    return ok(null)
  } catch (error) {
    // 已替换的恢复原内容（原来没有的文件删除），其余临时文件删除
    for (const [i, w] of writes.slice(0, done).entries()) {
      const original = before[i]
      await (
        original === null || original === undefined
          ? rm(w.file, { force: true })
          : writeFile(w.file, original, 'utf8')
      ).catch(() => undefined)
    }
    await Promise.all(temps.slice(done).map((t) => rm(t, { force: true })))
    return failed('commit', error)
  }
}
