/** 零脚本离屏 HTML 预览截图器：在禁用 JS 与外网拦截的隐藏 Electron BrowserWindow 中截图，供 Agent 视觉自审。 */
import { app, BrowserWindow, session } from 'electron'

const CAPTURE_TIMEOUT_MS = 4_500
const PAINT_SETTLE_MS = 90
const MAX_HTML_BYTES = 2_000_000
const MAX_DATA_URL_BYTES = 2_000_000
const PREVIEW_PARTITION = 'nw-html-mockup-offscreen'

export interface HtmlPreviewCaptureInput {
  readonly html: string
  readonly width: number
  readonly height: number
}

function hardenOfflinePartition(ses: Electron.Session): void {
  ses.webRequest.onBeforeRequest((details, callback) => {
    // 只放行 data: 内联文档与 data: 图片，彻底阻断一切外部网络或本地文件访问。
    callback({ cancel: !details.url.startsWith('data:') })
  })
  ses.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
  ses.setPermissionCheckHandler(() => false)
}

function createPreviewWindow(ses: Electron.Session, width: number, height: number): BrowserWindow {
  return new BrowserWindow({
    width,
    height,
    useContentSize: true,
    show: false,
    frame: false,
    transparent: false,
    backgroundColor: '#14171c',
    webPreferences: {
      session: ses,
      offscreen: true,
      javascript: false,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true
    }
  })
}

async function captureInWindow(
  ses: Electron.Session,
  input: HtmlPreviewCaptureInput
): Promise<string | null> {
  const width = Math.max(120, Math.min(1920, Math.round(input.width)))
  const height = Math.max(120, Math.min(1080, Math.round(input.height)))
  const win = createPreviewWindow(ses, width, height)
  let initialLoadDone = false
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => {
    if (initialLoadDone) event.preventDefault()
  })
  win.webContents.on('will-redirect', (event) => event.preventDefault())

  let timeoutTimer: ReturnType<typeof setTimeout> | null = null
  let settleTimer: ReturnType<typeof setTimeout> | null = null
  try {
    const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(input.html)}`
    if (dataUrl.length > MAX_DATA_URL_BYTES) return null
    const work = (async (): Promise<string | null> => {
      const loaded = win.loadURL(dataUrl)
      loaded.catch(() => undefined)
      await loaded
      initialLoadDone = true
      await new Promise<void>((resolve) => {
        settleTimer = setTimeout(resolve, PAINT_SETTLE_MS)
      })
      if (win.isDestroyed()) return null
      const image = await win.webContents.capturePage()
      const png = image.toPNG()
      return png.byteLength > 0 ? png.toString('base64') : null
    })()
    work.catch(() => undefined)
    const timedOut = new Promise<never>((_resolve, reject) => {
      timeoutTimer = setTimeout(
        () => reject(new Error('html preview capture timeout')),
        CAPTURE_TIMEOUT_MS
      )
    })
    return await Promise.race([work, timedOut])
  } catch {
    // 离屏截图属于最佳努力的辅助预览，超时或窗口异常时静默降级为无图。
    return null
  } finally {
    if (timeoutTimer) clearTimeout(timeoutTimer)
    if (settleTimer) clearTimeout(settleTimer)
    if (!win.isDestroyed()) win.destroy()
  }
}

export function createHtmlPreviewCapturer(): (
  input: HtmlPreviewCaptureInput
) => Promise<string | null> {
  let partitionHooked = false
  let queue: Promise<unknown> = Promise.resolve()

  function ensureOfflinePartition(): Electron.Session {
    const ses = session.fromPartition(PREVIEW_PARTITION, { cache: false })
    if (!partitionHooked) {
      partitionHooked = true
      hardenOfflinePartition(ses)
    }
    return ses
  }

  return (input) => {
    if (!app.isReady() || Buffer.byteLength(input.html, 'utf8') > MAX_HTML_BYTES) {
      return Promise.resolve(null)
    }
    const run = queue.then(() => captureInWindow(ensureOfflinePartition(), input))
    queue = run.catch(() => undefined)
    return run
  }
}
