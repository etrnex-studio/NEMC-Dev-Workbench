import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runProcess, runStreaming } from './process-runner'

/** 用当前的 Node 当作子进程：分几段写出 stdout。 */
const SCRIPT = [
  "process.stdout.write('first\\r\\nsec')",
  "setTimeout(() => process.stdout.write('ond\\n\\nlast'), 50)"
].join(';')

describe('runStreaming', () => {
  it('reports stdout line by line, joining lines split across chunks', async () => {
    const lines: string[] = []
    const result = await runStreaming(process.execPath, ['-e', SCRIPT], {
      timeoutMs: 10_000,
      onStdout: (line) => lines.push(line)
    })
    expect(result).toMatchObject({ code: 0, error: null })
    expect(lines).toEqual(['first', 'second', 'last'])
  })

  it('reports stderr line by line too, so a progress line split across chunks stays whole', async () => {
    const script = [
      "process.stderr.write('@@progress 3 10 1')",
      "setTimeout(() => process.stderr.write('5\\npip\\r'), 50)"
    ].join(';')
    const lines: string[] = []
    await runStreaming(process.execPath, ['-e', script], {
      timeoutMs: 10_000,
      onOutput: (line) => lines.push(line)
    })
    expect(lines).toEqual(['@@progress 3 10 15', 'pip'])
  })

  it('ends a process whose signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    const result = await runStreaming(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], {
      timeoutMs: 10_000,
      signal: controller.signal
    })
    expect(result).toMatchObject({ code: null, error: 'failed' })
  })
})

describe.runIf(process.platform === 'win32')('starting a batch file directly', () => {
  it('returns a failed result instead of throwing (Windows refuses .cmd without a shell)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'runner-'))
    const file = join(dir, 'fake-python.cmd')
    await writeFile(file, '@echo off\r\n')
    try {
      for (const run of [runProcess, runStreaming]) {
        expect(await run(file, ['-c', 'x'])).toMatchObject({ code: null, error: 'failed' })
      }
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
