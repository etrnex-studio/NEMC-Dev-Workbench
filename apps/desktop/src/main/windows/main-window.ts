import { join } from 'node:path'
import { app, BrowserWindow } from 'electron'
import { APP_ENTRY_URL } from './app-protocol'
import { hardenWebContents, secureWebPreferences } from './security'
import { chromeOptions, trackChrome } from './window-theme'

/** 渲染进程入口：开发模式使用 dev server，否则经 app:// 协议读取打包出的渲染目录。 */
export interface RendererEntry {
  readonly devUrl?: string | undefined
  /** 入口页的地址（dev server 或 app://renderer/index.html）。 */
  readonly url: string
  /** 打包出的渲染目录（app:// 协议从这里读文件）。 */
  readonly dir: string
}

export function resolveRendererEntry(): RendererEntry {
  const devUrl = app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL']
  return { devUrl, url: devUrl ?? APP_ENTRY_URL, dir: join(__dirname, '../renderer') }
}

/** 入口页加上路由（hash）。 */
export const pageUrl = (entry: RendererEntry, hash = ''): string =>
  hash ? `${entry.url}#${hash}` : entry.url

const originOf = (url: string): string | null => {
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

/** IPC 与导航只信任应用自身的页面：开发时按 dev server 的源比较，否则为入口页本身（可带路由）。 */
export function isTrustedRendererUrl(url: string, entry: RendererEntry): boolean {
  if (entry.devUrl) return originOf(url) !== null && originOf(url) === originOf(entry.devUrl)
  return url === entry.url || url.startsWith(`${entry.url}#`)
}

/** 窗口图标：Windows 用多尺寸 ICO，任务栏等小尺寸直接取预先渲染好的那一档。 */
export const appIcon = (): string =>
  join(__dirname, '../../resources', process.platform === 'win32' ? 'icon.ico' : 'icon.png')

export function createMainWindow(entry: RendererEntry): BrowserWindow {
  const window = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    ...chromeOptions(),
    icon: appIcon(),
    webPreferences: secureWebPreferences()
  })
  hardenWebContents(window.webContents, (url) => isTrustedRendererUrl(url, entry))
  trackChrome(window)
  window.once('ready-to-show', () => window.show())
  void window.loadURL(pageUrl(entry))
  return window
}

/** 把窗口带到前台；系统不允许后台程序抢焦点时，让任务栏按钮闪烁提示。 */
export function bringToFront(window: BrowserWindow): void {
  if (window.isMinimized()) window.restore()
  if (!window.isVisible()) window.show()
  window.focus()
  if (window.isFocused()) return
  window.flashFrame(true)
  window.once('focus', () => window.flashFrame(false))
}
