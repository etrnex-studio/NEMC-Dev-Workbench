import { ok, type Result } from '@workbench/shared'
import { computed, effectScope, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LogChunk } from '../../../../../shared/dto/logs'
import { useLogFind } from './use-log-find'
import { useLogLines } from './use-log-lines'

type Listener = (chunk: LogChunk) => void

const state = vi.hoisted(() => ({
  listeners: new Set<Listener>(),
  read: vi.fn<(id: string, since: number) => Promise<Result<LogChunk>>>()
}))

vi.mock('../../../ipc/client', () => ({
  subscribe: (_channel: string, listener: Listener) => {
    state.listeners.add(listener)
    return () => void state.listeners.delete(listener)
  }
}))

vi.mock('../logs-api', () => ({
  logsApi: { read: (id: string, since: number) => state.read(id, since) }
}))

const emitAppended = (chunk: LogChunk): void => {
  for (const listener of state.listeners) listener(chunk)
}

const emptyChunk = (sourceId: string, next = 0): LogChunk => ({
  sourceId,
  lines: [],
  next,
  dropped: 0
})

describe('useLogLines', () => {
  beforeEach(() => {
    state.listeners.clear()
    state.read.mockReset()
  })

  it('运行时通过 logs:appended 推送的新行能实时驱动 computed 与查找视图更新', async () => {
    state.read.mockResolvedValue(ok(emptyChunk('live-1')))
    const scope = effectScope()
    const selectedId = ref<string | null>('live-1')
    const mounted = scope.run(() => {
      const lines = useLogLines(selectedId)
      const all = computed(() => lines.current.value?.lines ?? [])
      const find = useLogFind(all)
      return { lines, all, find }
    })
    if (!mounted) throw new Error('scope')
    const { lines, all, find } = mounted

    await vi.waitFor(() => expect(state.read).toHaveBeenCalledWith('live-1', 0))
    await nextTick()
    expect(find.visible.value).toEqual([])

    emitAppended({
      sourceId: 'live-1',
      lines: [
        { seq: 1, text: '[Python] [INFO][Developer] boot', at: 1 },
        { seq: 2, text: '[Python] [ERROR] failed', at: 2 }
      ],
      next: 2,
      dropped: 0
    })
    await nextTick()
    expect(all.value.map((l) => l.text)).toEqual([
      '[Python] [INFO][Developer] boot',
      '[Python] [ERROR] failed'
    ])
    expect(find.visible.value.map((l) => l.seq)).toEqual([1, 2])

    lines.clearView()
    await nextTick()
    expect(find.visible.value).toEqual([])

    emitAppended({
      sourceId: 'live-1',
      lines: [{ seq: 3, text: '[Python] [INFO] after clear', at: 3 }],
      next: 3,
      dropped: 0
    })
    await nextTick()
    expect(find.visible.value.map((l) => l.seq)).toEqual([3])
    scope.stop()
  })

  it('首帧读取尚未返回时到达的 logs:appended 会被暂存并在加载完成后补入且不重复', async () => {
    let resolveRead: ((r: Result<LogChunk>) => void) | undefined
    state.read.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRead = resolve
        })
    )
    const scope = effectScope()
    const selectedId = ref<string | null>('live-2')
    const mounted = scope.run(() => {
      const lines = useLogLines(selectedId)
      return { all: computed(() => lines.current.value?.lines ?? []) }
    })
    if (!mounted) throw new Error('scope')
    const { all } = mounted

    await vi.waitFor(() => expect(resolveRead).toBeDefined())
    emitAppended({
      sourceId: 'live-2',
      lines: [{ seq: 1, text: '[Python] early line', at: 1 }],
      next: 1,
      dropped: 0
    })
    resolveRead?.(ok(emptyChunk('live-2')))

    await vi.waitFor(() => expect(all.value.map((l) => l.text)).toEqual(['[Python] early line']))
    scope.stop()
  })
})
