import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MessageChannel } from 'node:worker_threads'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  attachProcessWorkerPort,
  computeTreeSizeInWorker,
  computeTreeSizeSumInWorker,
  execProcessDirect,
  spawnStreamingDirect,
  type ProcessResult,
  type ProcessWorkerMessage
} from './process-worker'

let root = ''

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nw-proc-worker-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('process-worker direct helpers', () => {
  it('execProcessDirect 支持正常退出、非零退出码、环境变量、not_found 与 timeout', async () => {
    const ok = await execProcessDirect({
      file: process.execPath,
      args: ['-e', 'process.stdout.write(process.env.NW_TEST_VAR || "")'],
      env: { NW_TEST_VAR: 'hello-worker' }
    })
    expect(ok).toEqual({ code: 0, stdout: 'hello-worker', stderr: '', error: null })

    const nonZero = await execProcessDirect({
      file: process.execPath,
      args: ['-e', 'process.stderr.write("bad"); process.exit(3)']
    })
    expect(nonZero).toEqual({ code: 3, stdout: '', stderr: 'bad', error: null })

    const missing = await execProcessDirect({
      file: join(root, 'definitely-missing-executable.exe'),
      args: []
    })
    expect(missing).toMatchObject({ code: null, error: 'not_found' })

    const timedOut = await execProcessDirect({
      file: process.execPath,
      args: ['-e', 'setTimeout(() => {}, 5000)'],
      timeoutMs: 120
    })
    expect(timedOut).toMatchObject({ code: null, error: 'timeout' })
  })

  it('spawnStreamingDirect 支持运行中 AbortSignal 中止与超时', async () => {
    const controller = new AbortController()
    const running = spawnStreamingDirect(
      {
        file: process.execPath,
        args: ['-e', 'process.stdout.write("ready\\n"); setTimeout(() => {}, 5000)'],
        timeoutMs: 10_000
      },
      {
        signal: controller.signal,
        onStdout: (line) => {
          if (line === 'ready') controller.abort()
        }
      }
    )
    const aborted = await running
    expect(aborted).toMatchObject({ code: null, error: 'failed' })

    const timedOut = await spawnStreamingDirect({
      file: process.execPath,
      args: ['-e', 'setTimeout(() => {}, 5000)'],
      timeoutMs: 120
    })
    expect(timedOut).toMatchObject({ code: null, error: 'timeout' })
  })

  it('computeTreeSizeInWorker 与 Sum 跳过符号链接/联接并正确累加', async () => {
    const linked = join(root, 'linked-target')
    const dirA = join(root, 'a')
    const dirB = join(root, 'b')
    await mkdir(linked, { recursive: true })
    await writeFile(join(linked, 'big.bin'), 'x'.repeat(200))
    await mkdir(join(dirA, 'nested'), { recursive: true })
    await writeFile(join(dirA, 'nested', 'one.txt'), '12345')
    await symlink(linked, join(dirA, 'jump'), 'junction')
    await mkdir(dirB, { recursive: true })
    await writeFile(join(dirB, 'two.txt'), '1234567')

    expect(await computeTreeSizeInWorker(dirA)).toBe(5)
    expect(await computeTreeSizeInWorker(join(root, 'missing'))).toBe(0)
    expect(await computeTreeSizeSumInWorker([dirA, dirB, join(root, 'missing')])).toBe(12)
  })
})

describe('attachProcessWorkerPort', () => {
  it('通过 MessageChannel 正确处理 run、stream、abort 与 tree-size-sum', async () => {
    const { port1, port2 } = new MessageChannel()
    attachProcessWorkerPort(port2)
    try {
      const sendAndWait = <T>(req: unknown, onLine?: (msg: ProcessWorkerMessage) => void) =>
        new Promise<T>((resolve, reject) => {
          const handler = (msg: ProcessWorkerMessage) => {
            if (msg.type === 'stdout' || msg.type === 'stderr') {
              onLine?.(msg)
              return
            }
            port1.off('message', handler)
            if (msg.type === 'result') resolve(msg.result as T)
            else reject(new Error(msg.error))
          }
          port1.on('message', handler)
          port1.postMessage(req)
        })

      const runRes = await sendAndWait<ProcessResult>({
        id: 1,
        kind: 'run',
        input: { file: process.execPath, args: ['-e', 'process.stdout.write("ok")'] }
      })
      expect(runRes).toEqual({ code: 0, stdout: 'ok', stderr: '', error: null })

      const lines: string[] = []
      const streamRes = await sendAndWait<ProcessResult>(
        {
          id: 2,
          kind: 'stream',
          input: {
            file: process.execPath,
            args: ['-e', 'process.stdout.write("line1\\n"); setTimeout(() => {}, 5000)'],
            wantStdout: true,
            timeoutMs: 10_000
          }
        },
        (msg) => {
          if (msg.type === 'stdout') {
            lines.push(msg.line)
            port1.postMessage({ id: 3, kind: 'abort', targetId: 2 })
          }
        }
      )
      expect(lines).toEqual(['line1'])
      expect(streamRes).toMatchObject({ code: null, error: 'failed' })

      await writeFile(join(root, 'item.bin'), '123456')
      const size = await sendAndWait<number>({
        id: 4,
        kind: 'tree-size-sum',
        paths: [join(root, 'item.bin')]
      })
      expect(size).toBe(6)
    } finally {
      port1.close()
      port2.close()
    }
  })
})
