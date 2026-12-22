/** 插件离屏透明 HTML/WebView 帧渲染器：复用 Electron 内置 Chromium 确定性渲染透明 PNG 叠层，严控离线沙箱、并发与内存配额。 */
import { randomUUID } from 'node:crypto'
import type {
  PluginOffscreenFrameResult,
  PluginOffscreenRenderInput,
  PluginOffscreenSessionInput
} from '@workbench/plugin-contract'
import { app, BrowserWindow, session } from 'electron'

const MAX_HTML_BYTES = 1_400_000
const MAX_DATA_URL_BYTES = 2_000_000 // 严控在 Chromium ~2MiB kMaxURLChars 上限以内
const MAX_FRAME_CONTEXT_BYTES = 256_000
const MAX_SESSIONS_PER_PLUGIN = 4
const MAX_TOTAL_SESSIONS = 8
const MAX_QUEUE_DEPTH = 32
const LOAD_TIMEOUT_MS = 6_000
const FRAME_TIMEOUT_MS = 3_500
const SESSION_IDLE_MS = 60_000

interface OffscreenSession {
  readonly id: string
  readonly pluginId: string
  readonly win: BrowserWindow
  readonly width: number
  readonly height: number
  idleTimer: ReturnType<typeof setTimeout> | null
  queue: Promise<unknown>
  pendingCount: number
  closed: boolean
}

export interface PluginOffscreenRenderer {
  renderHtml(
    pluginId: string,
    input: PluginOffscreenRenderInput
  ): Promise<PluginOffscreenFrameResult>
  createSession(
    pluginId: string,
    input: PluginOffscreenSessionInput
  ): Promise<{ readonly sessionId: string }>
  renderFrame(
    pluginId: string,
    sessionId: string,
    frameContext?: Readonly<Record<string, unknown>>
  ): Promise<PluginOffscreenFrameResult>
  destroySession(pluginId: string, sessionId: string): Promise<void>
  destroyForPlugin(pluginId: string): void
  dispose(): void
}

function clampDims(
  width: number,
  height: number
): { readonly width: number; readonly height: number } {
  const w = Math.max(64, Math.min(3840, Math.round(Number(width) || 1920)))
  const h = Math.max(64, Math.min(2160, Math.round(Number(height) || 1080)))
  return { width: w, height: h }
}

function hardenPartition(ses: Electron.Session): void {
  ses.webRequest.onBeforeRequest((details, callback) => {
    // 仅允许内联 data: 文档与资源，彻底阻断外网与本地文件访问。
    callback({ cancel: !details.url.startsWith('data:') })
  })
  ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false))
  ses.setPermissionCheckHandler(() => false)
}

function createOffscreenWindow(opts: {
  readonly ses: Electron.Session
  readonly width: number
  readonly height: number
  readonly transparent: boolean
}): BrowserWindow {
  const { ses, width, height, transparent } = opts
  const win = new BrowserWindow({
    width,
    height,
    useContentSize: true,
    show: false,
    frame: false,
    transparent,
    backgroundColor: transparent ? '#00000000' : '#000000',
    webPreferences: {
      session: ses,
      offscreen: true,
      backgroundThrottling: false,
      javascript: true,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true
    }
  })
  win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')
  return win
}

async function loadDocument(win: BrowserWindow, html: string): Promise<void> {
  if (Buffer.byteLength(html, 'utf8') > MAX_HTML_BYTES) {
    throw new Error('离屏 HTML 内容超出 1.4MB 上限')
  }
  const b64 = Buffer.from(html, 'utf8').toString('base64')
  const dataUrl = `data:text/html;charset=utf-8;base64,${b64}`
  if (dataUrl.length > MAX_DATA_URL_BYTES) {
    throw new Error('离屏 HTML 编码后体积超过 Chromium 2MB URL 上限')
  }

  let initialLoaded = false
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (ev, url) => {
    if (initialLoaded || url !== dataUrl) ev.preventDefault()
  })
  win.webContents.on('will-frame-navigate', (ev) => ev.preventDefault())
  win.webContents.on('will-redirect', (ev) => ev.preventDefault())
  win.webContents.on('will-attach-webview', (ev) => ev.preventDefault())

  let timer: ReturnType<typeof setTimeout> | null = null
  try {
    const loadP = win.loadURL(dataUrl)
    loadP.catch(() => undefined)
    const closedP = new Promise<never>((_res, rej) => {
      win.once('closed', () => rej(new Error('离屏渲染窗口在加载期间被关闭')))
    })
    closedP.catch(() => undefined)
    const timeoutP = new Promise<never>((_res, rej) => {
      timer = setTimeout(() => rej(new Error('离屏 HTML 加载超时')), LOAD_TIMEOUT_MS)
    })
    await Promise.race([loadP, closedP, timeoutP])
    initialLoaded = true
    win.webContents.setZoomFactor(1)
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function executeFrameCapture(opts: {
  readonly win: BrowserWindow
  readonly width: number
  readonly height: number
  readonly serialized: string | null
}): Promise<PluginOffscreenFrameResult> {
  const { win, width, height, serialized } = opts
  if (serialized !== null) {
    await win.webContents.executeJavaScript(
      `if (typeof window.onCinemaFrame === 'function') { window.onCinemaFrame(${serialized}); } true;`,
      false
    )
  }
  // 等待两帧 rAF 让 DOM 样式与布局彻底提交后再抓帧。
  await win.webContents.executeJavaScript(
    `new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))`,
    false
  )
  if (win.isDestroyed()) throw new Error('离屏渲染窗口已销毁')
  let image = await win.webContents.capturePage()
  const capSize = image.getSize()
  // 高 DPI 缩放归一化：确保输出 PNG 像素严格等于请求的逻辑分辨率，避免叠层裁剪。
  if (
    capSize.width > 0 &&
    capSize.height > 0 &&
    (capSize.width !== width || capSize.height !== height)
  ) {
    image = image.resize({ width, height, quality: 'good' })
  }
  const png = image.toPNG()
  if (png.byteLength === 0) throw new Error('离屏抓帧输出为空')
  const finalSize = image.getSize()
  return {
    pngBase64: png.toString('base64'),
    width: finalSize.width || width,
    height: finalSize.height || height
  }
}

async function captureWindowFrame(opts: {
  readonly win: BrowserWindow
  readonly width: number
  readonly height: number
  readonly frameContext?: Readonly<Record<string, unknown>>
}): Promise<PluginOffscreenFrameResult> {
  const { win, width, height, frameContext } = opts
  if (win.isDestroyed()) throw new Error('离屏渲染窗口已销毁')
  let serialized: string | null = null
  if (frameContext && typeof frameContext === 'object' && !Array.isArray(frameContext)) {
    serialized = JSON.stringify(frameContext)
    if (Buffer.byteLength(serialized, 'utf8') > MAX_FRAME_CONTEXT_BYTES) {
      throw new Error('离屏帧上下文 frameContext 超出 256KB 上限')
    }
  }
  let timer: ReturnType<typeof setTimeout> | null = null
  let onClosed: (() => void) | null = null
  try {
    const work = executeFrameCapture({ win, width, height, serialized })
    work.catch(() => undefined)
    const closedP = new Promise<never>((_res, rej) => {
      onClosed = () => rej(new Error('离屏渲染窗口在抓帧期间已关闭'))
      win.once('closed', onClosed)
    })
    closedP.catch(() => undefined)
    const timeoutP = new Promise<never>((_res, rej) => {
      timer = setTimeout(() => rej(new Error('离屏帧渲染超时')), FRAME_TIMEOUT_MS)
    })
    return await Promise.race([work, closedP, timeoutP])
  } finally {
    if (timer) clearTimeout(timer)
    if (onClosed && !win.isDestroyed()) win.removeListener('closed', onClosed)
  }
}

interface OffscreenPoolState {
  readonly hookedPartitions: Set<string>
  readonly sessions: Map<string, OffscreenSession>
  activeOneShots: number
}

function getPluginPartition(state: OffscreenPoolState, pluginId: string): Electron.Session {
  const safeId = pluginId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 48) || 'default'
  const partName = `nw-plugin-offscreen-${safeId}`
  const ses = session.fromPartition(partName, { cache: false })
  if (!state.hookedPartitions.has(partName)) {
    state.hookedPartitions.add(partName)
    hardenPartition(ses)
  }
  return ses
}

function closeOffscreenSession(state: OffscreenPoolState, entry: OffscreenSession): void {
  entry.closed = true
  if (entry.idleTimer) {
    clearTimeout(entry.idleTimer)
    entry.idleTimer = null
  }
  state.sessions.delete(entry.id)
  if (!entry.win.isDestroyed()) entry.win.destroy()
}

function armSessionIdleTimer(state: OffscreenPoolState, entry: OffscreenSession): void {
  if (entry.closed) return
  if (entry.idleTimer) clearTimeout(entry.idleTimer)
  entry.idleTimer = setTimeout(() => closeOffscreenSession(state, entry), SESSION_IDLE_MS)
}

function pauseSessionIdleTimer(entry: OffscreenSession): void {
  if (entry.idleTimer) {
    clearTimeout(entry.idleTimer)
    entry.idleTimer = null
  }
}

async function renderOneShotHtml(
  state: OffscreenPoolState,
  pluginId: string,
  input: PluginOffscreenRenderInput
): Promise<PluginOffscreenFrameResult> {
  if (!app.isReady()) throw new Error('Electron 应用尚未就绪')
  if (state.activeOneShots + state.sessions.size >= MAX_TOTAL_SESSIONS) {
    throw new Error('离屏渲染并发数已达上限，请稍后重试')
  }
  state.activeOneShots += 1
  const { width, height } = clampDims(input.width, input.height)
  const transparent = input.transparent !== false
  const win = createOffscreenWindow({
    ses: getPluginPartition(state, pluginId),
    width,
    height,
    transparent
  })
  try {
    await loadDocument(win, input.html)
    return await captureWindowFrame({ win, width, height, frameContext: input.frameContext })
  } finally {
    state.activeOneShots = Math.max(0, state.activeOneShots - 1)
    if (!win.isDestroyed()) win.destroy()
  }
}

async function createManagedSession(
  state: OffscreenPoolState,
  pluginId: string,
  input: PluginOffscreenSessionInput
): Promise<{ readonly sessionId: string }> {
  if (!app.isReady()) throw new Error('Electron 应用尚未就绪')
  let pluginCount = 0
  for (const s of state.sessions.values()) {
    if (s.pluginId === pluginId) pluginCount += 1
  }
  if (
    pluginCount >= MAX_SESSIONS_PER_PLUGIN ||
    state.activeOneShots + state.sessions.size >= MAX_TOTAL_SESSIONS
  ) {
    throw new Error('离屏渲染会话数已达上限，请先释放闲置会话')
  }
  const { width, height } = clampDims(input.width, input.height)
  const transparent = input.transparent !== false
  const win = createOffscreenWindow({
    ses: getPluginPartition(state, pluginId),
    width,
    height,
    transparent
  })
  try {
    await loadDocument(win, input.html)
  } catch (err) {
    if (!win.isDestroyed()) win.destroy()
    throw err
  }
  const id = `off_${randomUUID().slice(0, 12)}`
  const entry: OffscreenSession = {
    id,
    pluginId,
    win,
    width,
    height,
    idleTimer: null,
    queue: Promise.resolve(),
    pendingCount: 0,
    closed: false
  }
  state.sessions.set(id, entry)
  armSessionIdleTimer(state, entry)
  return { sessionId: id }
}

function enqueueSessionFrame(
  state: OffscreenPoolState,
  entry: OffscreenSession,
  frameContext?: Readonly<Record<string, unknown>>
): Promise<PluginOffscreenFrameResult> {
  if (entry.pendingCount >= MAX_QUEUE_DEPTH) {
    throw new Error('离屏帧渲染队列已满，请等待当前批次完成')
  }
  entry.pendingCount += 1
  pauseSessionIdleTimer(entry)
  const next = entry.queue.then(async () => {
    if (entry.closed || entry.win.isDestroyed()) throw new Error('离屏渲染会话已关闭')
    try {
      return await captureWindowFrame({
        win: entry.win,
        width: entry.width,
        height: entry.height,
        frameContext
      })
    } catch (err) {
      // 渲染超时或异常时强制销毁该会话窗口，防止死循环脚本永久占死渲染线程。
      closeOffscreenSession(state, entry)
      throw err
    } finally {
      entry.pendingCount = Math.max(0, entry.pendingCount - 1)
      if (!entry.closed && entry.pendingCount === 0) armSessionIdleTimer(state, entry)
    }
  })
  entry.queue = next.catch(() => undefined)
  return next
}

export function createPluginOffscreenRenderer(): PluginOffscreenRenderer {
  const state: OffscreenPoolState = {
    hookedPartitions: new Set<string>(),
    sessions: new Map<string, OffscreenSession>(),
    activeOneShots: 0
  }
  return {
    renderHtml: (pluginId, input) => renderOneShotHtml(state, pluginId, input),
    createSession: (pluginId, input) => createManagedSession(state, pluginId, input),
    async renderFrame(pluginId, sessionId, frameContext) {
      const entry = state.sessions.get(sessionId)
      if (!entry || entry.pluginId !== pluginId || entry.closed) {
        throw new Error(`找不到属于该插件的离屏会话：${sessionId}`)
      }
      return enqueueSessionFrame(state, entry, frameContext)
    },
    async destroySession(pluginId, sessionId) {
      const entry = state.sessions.get(sessionId)
      if (entry && entry.pluginId === pluginId) closeOffscreenSession(state, entry)
    },
    destroyForPlugin(pluginId) {
      for (const entry of [...state.sessions.values()]) {
        if (entry.pluginId === pluginId) closeOffscreenSession(state, entry)
      }
    },
    dispose() {
      for (const entry of [...state.sessions.values()]) closeOffscreenSession(state, entry)
    }
  }
}
