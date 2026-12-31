import { EventEmitter } from 'node:events'
import { MessageChannel } from 'node:worker_threads'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachProcessWorkerPort, type ProcessWorkerRequest } from '../workers/process-worker'
import { createProcessWorkerHost, type ProcessWorkerLike } from './process-worker-host'

class FakeWorker extends EventEmitter implements ProcessWorkerLike {
  terminated = false
  refCount = 0
  unrefCount = 0
  throwOnPost: Error | null = null
  readonly sent: ProcessWorkerRequest[] = []

  postMessage(data: unknown): void {
    if (this.throwOnPost) throw this.throwOnPost
    this.sent.push(data as ProcessWorkerRequest)
  }

  ref(): void {
    this.refCount += 1
  }

  unref(): void {
    this.unrefCount += 1
  }

  async terminate(): Promise<number> {
    this.terminated = true
    return 0
  }
}

class ChannelWorker extends EventEmitter implements ProcessWorkerLike {
  private readonly channel = new MessageChannel()

  constructor() {
    super()
    attachProcessWorkerPort(this.channel.port2)
    this.channel.port1.on('message', (msg) => this.emit('message', msg))
  }

  postMessage(value: unknown): void {
    this.channel.port1.postMessage(value)
  }

  ref(): void {}
  unref(): void {}

  async terminate(): Promise<number> {
    this.channel.port1.close()
    this.channel.port2.close()
    return 0
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('createProcessWorkerHost', () => {
  it('按需延迟启动工作线程，空闲超时后自动回收并在下次调用时重建', async () => {
    vi.useFakeTimers()
    const workers: FakeWorker[] = []
    const host = createProcessWorkerHost({
      workerPath: '/mock/process-worker.js',
      idleTimeoutMs: 500,
      createWorker: () => {
        const w = new FakeWorker()
        workers.push(w)
        return w
      }
    })

    expect(workers).toHaveLength(0)

    const p1 = host.runProcess({ file: 'git.exe', args: ['--version'] })
    expect(workers).toHaveLength(1)
    const first = workers[0]
    expect(first?.refCount).toBe(1)
    const reqId = first?.sent[0]?.id ?? 0
    first?.emit('message', {
      id: reqId,
      type: 'result',
      result: { code: 0, stdout: 'git 2.45', stderr: '', error: null }
    })
    expect(await p1).toEqual({ code: 0, stdout: 'git 2.45', stderr: '', error: null })
    expect(first?.unrefCount).toBe(1)
    expect(first?.terminated).toBe(false)

    await vi.advanceTimersByTimeAsync(500)
    expect(first?.terminated).toBe(true)

    const p2 = host.treeSize('D:\\saves')
    expect(workers).toHaveLength(2)
    const second = workers[1]
    second?.emit('message', { id: second.sent[0]?.id ?? 0, type: 'result', result: 42 })
    expect(await p2).toBe(42)

    host.dispose()
    expect(second?.terminated).toBe(true)
  })

  it('流式运行转发 stdout/stderr 行，并在 AbortSignal 触发时发送 abort 消息', async () => {
    const workers: FakeWorker[] = []
    const host = createProcessWorkerHost({
      createWorker: () => {
        const w = new FakeWorker()
        workers.push(w)
        return w
      }
    })

    const alreadyAborted = new AbortController()
    alreadyAborted.abort()
    expect(
      await host.runStreaming({ file: 'python.exe', args: [] }, { signal: alreadyAborted.signal })
    ).toMatchObject({ code: null, error: 'failed' })
    expect(workers).toHaveLength(0)

    const controller = new AbortController()
    const stdoutLines: string[] = []
    const stderrLines: string[] = []
    const pending = host.runStreaming(
      { file: 'python.exe', args: ['-m', 'pip'] },
      {
        signal: controller.signal,
        onStdout: (line) => stdoutLines.push(line),
        onOutput: (line) => stderrLines.push(line)
      }
    )
    const worker = workers[0]
    const req = worker?.sent[0]
    expect(req).toMatchObject({ kind: 'stream', input: { wantStdout: true, wantStderr: true } })

    worker?.emit('message', { id: req?.id ?? 0, type: 'stdout', line: 'out-1' })
    worker?.emit('message', { id: req?.id ?? 0, type: 'stderr', line: 'err-1' })
    controller.abort()

    expect(worker?.sent[1]).toMatchObject({ kind: 'abort', targetId: req?.id })
    worker?.emit('message', {
      id: req?.id ?? 0,
      type: 'result',
      result: { code: null, stdout: 'out-1\n', stderr: 'err-1\n', error: 'failed' }
    })
    const result = await pending
    expect(stdoutLines).toEqual(['out-1'])
    expect(stderrLines).toEqual(['err-1'])
    expect(result).toMatchObject({ code: null, error: 'failed' })
    host.dispose()
  })

  it('工作线程崩溃时 runProcess 安全返回 failed 而不是抛出异常，且后续调用自动重建', async () => {
    const workers: FakeWorker[] = []
    const host = createProcessWorkerHost({
      createWorker: () => {
        const w = new FakeWorker()
        workers.push(w)
        return w
      }
    })

    const p1 = host.runProcess({ file: 'mcdk.exe', args: ['-v'] })
    const pTree = host.treeSize('D:\\big')
    workers[0]?.emit('exit', 1)

    expect(await p1).toEqual({ code: null, stdout: '', stderr: '', error: 'failed' })
    await expect(pTree).rejects.toThrow('已退出')

    const p2 = host.runProcess({ file: 'mcdk.exe', args: ['-v'] })
    expect(workers).toHaveLength(2)
    workers[1]?.emit('message', {
      id: workers[1].sent[0]?.id ?? 0,
      type: 'result',
      result: { code: 0, stdout: '1.0', stderr: '', error: null }
    })
    expect(await p2).toEqual({ code: 0, stdout: '1.0', stderr: '', error: null })
    expect(await host.treeSizeSum([])).toBe(0)
    host.dispose()
  })

  it('通过 MessageChannel 端到端执行真实子进程并流式回传', async () => {
    const host = createProcessWorkerHost({
      idleTimeoutMs: 60_000,
      createWorker: () => new ChannelWorker()
    })
    try {
      const lines: string[] = []
      const res = await host.runStreaming(
        {
          file: process.execPath,
          args: ['-e', 'process.stdout.write("hello\\nworld\\n")'],
          timeoutMs: 10_000
        },
        { onStdout: (line) => lines.push(line) }
      )
      expect(res).toMatchObject({ code: 0, error: null })
      expect(lines).toEqual(['hello', 'world'])
    } finally {
      host.dispose()
    }
  })
})
