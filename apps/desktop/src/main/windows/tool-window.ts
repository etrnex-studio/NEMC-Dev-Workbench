/** 工具窗口（日志与调试、性能分析）：独立的系统窗口，加载同一个渲染入口的 #/tools/<页> 路由，不带应用外壳；标题由页面按语言设置。 */
import { BrowserWindow } from 'electron'
import { appIcon, isTrustedRendererUrl, pageUrl, type RendererEntry } from './main-window'
import { hardenWebContents, secureWebPreferences } from './security'
import { chromeOptions, trackChrome } from './window-theme'

export interface ToolWindowOptions {
  /** 路由，例如 /tools/logs。 */
  readonly route: string
  readonly width: number
  readonly height: number
  readonly minWidth: number
  /** 带在路由上的实例（?source=）。 */
  readonly sourceId: string | null
}

export function createToolWindow(entry: RendererEntry, o: ToolWindowOptions): BrowserWindow {
  const window = new BrowserWindow({
    width: o.width,
    height: o.height,
    minWidth: o.minWidth,
    minHeight: 560,
    show: false,
    ...chromeOptions(),
    icon: appIcon(),
    webPreferences: secureWebPreferences({ spellcheck: false })
  })
  hardenWebContents(window.webContents, (url) => isTrustedRendererUrl(url, entry))
  trackChrome(window)
  window.once('ready-to-show', () => window.show())
  const hash = `${o.route}${o.sourceId ? `?source=${encodeURIComponent(o.sourceId)}` : ''}`
  void window.loadURL(pageUrl(entry, hash))
  return window
}

/** 已经打开时带到前台；返回是否已经打开。 */
export function focusExisting(window: BrowserWindow | null): boolean {
  if (!window || window.isDestroyed()) return false
  if (window.isMinimized()) window.restore()
  window.focus()
  return true
}
