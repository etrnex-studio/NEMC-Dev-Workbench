/** html-preview-capture 单元测试：离屏分区加固、并发串行化、整体超时保护与体积上限。 */
import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type BeforeRequestHandler = (
  details: { url: string },
  cb: (resp: { cancel?: boolean }) => void
) => void

let appReady = true
let activeWindows = 0
let maxActiveWindows = 0
let loadBehavior: () => Promise<void> = async () => undefined
let captureBehavior: () => Promise<{ toPNG: () => Buffer }> = async () => ({
  toPNG: () => Buffer.from('png-bytes')
})

const createdWindows: FakeWindow[] = []

class FakeWebContents extends EventEmitter {
  windowOpenHandler: (() => { action: string }) | null = null
  setWindowOpenHandler(fn: () => { action: string }): void {
    this.windowOpenHandler = fn
  }
  capturePage(): Promise<{ toPNG: () => Buffer }> {
    return captureBehavior()
  }
}

class FakeWindow {
  readonly webContents = new FakeWebContents()
  private destroyed = false
  loadedUrl = ''
  constructor(readonly opts: Record<string, unknown>) {
    activeWindows += 1
    maxActiveWindows = Math.max(maxActiveWindows, activeWindows)
    createdWindows.push(this)
  }
  loadURL(url: string): Promise<void> {
    this.loadedUrl = url
    return loadBehavior()
  }
  isDestroyed(): boolean {
    return this.destroyed
  }
  destroy(): void {
    if (!this.destroyed) {
      this.destroyed = true
      activeWindows -= 1
    }
  }
}

let beforeRequestHandler: BeforeRequestHandler | null = null
let permissionReqHandler: ((wc: unknown, p: string, cb: (ok: boolean) => void) => void) | null =
  null
let permissionCheckHandler: (() => boolean) | null = null
let fromPartitionCount = 0

vi.mock('electron', () => ({
  app: { isReady: () => appReady },
  BrowserWindow: class {
    constructor(opts: Record<string, unknown>) {
      return new FakeWindow(opts)
    }
  },
  session: {
    fromPartition: vi.fn(() => {
      fromPartitionCount += 1
      return {
        webRequest: {
          onBeforeRequest: (fn: BeforeRequestHandler) => {
            beforeRequestHandler = fn
          }
        },
        setPermissionRequestHandler: (
          fn: (wc: unknown, p: string, cb: (ok: boolean) => void) => void
        ) => {
          permissionReqHandler = fn
        },
        setPermissionCheckHandler: (fn: () => boolean) => {
          permissionCheckHandler = fn
        }
      }
    })
  }
}))

import { createHtmlPreviewCapturer } from './html-preview-capture'

describe('createHtmlPreviewCapturer', () => {
  beforeEach(() => {
    appReady = true
    activeWindows = 0
    maxActiveWindows = 0
    createdWindows.length = 0
    beforeRequestHandler = null
    permissionReqHandler = null
    permissionCheckHandler = null
    fromPartitionCount = 0
    loadBehavior = async () => undefined
    captureBehavior = async () => ({ toPNG: () => Buffer.from('png-bytes') })
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('加固离屏分区与窗口导航拦截，并正常返回 base64 PNG', async () => {
    const capture = createHtmlPreviewCapturer()
    const promise = capture({ html: '<div>ok</div>', width: 400, height: 300 })
    await vi.advanceTimersByTimeAsync(100)
    const png = await promise
    expect(png).toBe(Buffer.from('png-bytes').toString('base64'))
    expect(fromPartitionCount).toBe(1)

    const allowData = vi.fn()
    beforeRequestHandler?.({ url: 'data:text/html,hi' }, allowData)
    expect(allowData).toHaveBeenCalledWith({ cancel: false })
    const blockHttp = vi.fn()
    beforeRequestHandler?.({ url: 'https://example.com/a.png' }, blockHttp)
    expect(blockHttp).toHaveBeenCalledWith({ cancel: true })

    const permCb = vi.fn()
    permissionReqHandler?.({}, 'notifications', permCb)
    expect(permCb).toHaveBeenCalledWith(false)
    expect(permissionCheckHandler?.()).toBe(false)

    const win = createdWindows[0]
    expect(win?.loadedUrl.startsWith('data:text/html;charset=utf-8,')).toBe(true)
    expect(win?.webContents.windowOpenHandler?.()).toEqual({ action: 'deny' })
    const navEvt = { preventDefault: vi.fn() }
    win?.webContents.emit('will-navigate', navEvt)
    expect(navEvt.preventDefault).toHaveBeenCalled()
    const redirEvt = { preventDefault: vi.fn() }
    win?.webContents.emit('will-redirect', redirEvt)
    expect(redirEvt.preventDefault).toHaveBeenCalled()
    expect(win?.isDestroyed()).toBe(true)
  })

  it('并发截图串行执行，最多只存在 1 个隐藏窗口', async () => {
    const capture = createHtmlPreviewCapturer()
    const p1 = capture({ html: '<p>1</p>', width: 320, height: 240 })
    const p2 = capture({ html: '<p>2</p>', width: 320, height: 240 })
    await vi.advanceTimersByTimeAsync(250)
    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1).toBeTruthy()
    expect(r2).toBeTruthy()
    expect(maxActiveWindows).toBe(1)
  })

  it('整体超时覆盖 capturePage 卡死并销毁窗口且无未捕获拒绝', async () => {
    captureBehavior = () => new Promise(() => undefined)
    const capture = createHtmlPreviewCapturer()
    const p = capture({ html: '<p>slow</p>', width: 320, height: 240 })
    await vi.advanceTimersByTimeAsync(4_600)
    expect(await p).toBeNull()
    expect(createdWindows[0]?.isDestroyed()).toBe(true)
  })

  it('应用未就绪或 HTML 超过 2MB 上限时直接返回 null', async () => {
    const capture = createHtmlPreviewCapturer()
    appReady = false
    expect(await capture({ html: '<p>a</p>', width: 200, height: 200 })).toBeNull()
    appReady = true
    expect(await capture({ html: 'x'.repeat(2_000_001), width: 200, height: 200 })).toBeNull()
    expect(createdWindows).toHaveLength(0)
    // URI 编码后超过 2MB data URL 上限时提前返回 null 并销毁窗口
    expect(await capture({ html: '<'.repeat(700_000), width: 200, height: 200 })).toBeNull()
    expect(createdWindows[0]?.isDestroyed()).toBe(true)
  })
})
