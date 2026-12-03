/** file-watcher 单元测试：防抖、引用计数、error 容错与 selfWrites 过期回收。 */
import { EventEmitter } from 'node:events'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type WatchCallback = (event: string, filename: string | Buffer | null) => void

class FakeWatcher extends EventEmitter {
  closed = false
  constructor(readonly cb: WatchCallback) {
    super()
  }
  close(): void {
    this.closed = true
  }
  trigger(filename: string): void {
    this.cb('change', filename)
  }
}

const watchers: FakeWatcher[] = []
let throwOnWatch = false

vi.mock('node:fs', () => ({
  watch: vi.fn((_dir: string, _opts: unknown, cb: WatchCallback) => {
    if (throwOnWatch) throw new Error('ENOENT')
    const w = new FakeWatcher(cb)
    watchers.push(w)
    return w
  })
}))

import { createFileWatcher } from './file-watcher'

describe('createFileWatcher', () => {
  beforeEach(() => {
    watchers.length = 0
    throwOnWatch = false
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('按目录引用计数复用 watcher 并做防抖通知', async () => {
    const fw = createFileWatcher()
    const a = vi.fn()
    const b = vi.fn()
    const offA = fw.watchDir('/proj/ui', a)
    const offB = fw.watchDir('/proj/ui', b)
    expect(watchers).toHaveLength(1)

    watchers[0]?.trigger('hud.json')
    watchers[0]?.trigger('hud.json')
    await vi.advanceTimersByTimeAsync(160)
    expect(a).toHaveBeenCalledTimes(1)
    expect(b).toHaveBeenCalledTimes(1)
    expect(a).toHaveBeenCalledWith(resolve('/proj/ui', 'hud.json'))

    offA()
    expect(watchers[0]?.closed).toBe(false)
    offB()
    expect(watchers[0]?.closed).toBe(true)
    fw.dispose()
  })

  it('watcher 发出 error 时自动关闭并移除映射，不引发未捕获异常', () => {
    const fw = createFileWatcher()
    const cb = vi.fn()
    fw.watchDir('/proj/removed', cb)
    expect(watchers).toHaveLength(1)

    expect(() => watchers[0]?.emit('error', new Error('EPERM'))).not.toThrow()
    expect(watchers[0]?.closed).toBe(true)

    // 同一目录再次监听会新建 watcher，不会复用已失效句柄。
    fw.watchDir('/proj/removed', cb)
    expect(watchers).toHaveLength(2)
    fw.dispose()
  })

  it('忽略自身写回并在超过 64 条且过期后自动清扫 selfWrites', async () => {
    const fw = createFileWatcher()
    const cb = vi.fn()
    fw.watchDir('/proj/ui', cb)
    const target = resolve('/proj/ui', 'panel.json')

    fw.markSelfWrite(target)
    watchers[0]?.trigger('panel.json')
    await vi.advanceTimersByTimeAsync(160)
    expect(cb).not.toHaveBeenCalled()

    // 写入超过 64 条记录并推进时间使旧条目过期，再触发一次标记清扫。
    for (let i = 0; i < 70; i++) {
      fw.markSelfWrite(resolve('/proj/ui', `f${i}.json`))
    }
    await vi.advanceTimersByTimeAsync(1300)
    fw.markSelfWrite(resolve('/proj/ui', 'fresh.json'))

    watchers[0]?.trigger('panel.json')
    await vi.advanceTimersByTimeAsync(160)
    expect(cb).toHaveBeenCalledTimes(1)
    fw.dispose()
  })

  it('watch 抛错时安全返回空取消函数，dispose 清理所有资源', () => {
    throwOnWatch = true
    const fw = createFileWatcher()
    const unsub = fw.watchDir('/missing', vi.fn())
    expect(() => unsub()).not.toThrow()
    expect(() => fw.dispose()).not.toThrow()
  })
})
