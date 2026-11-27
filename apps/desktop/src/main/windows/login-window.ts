import { BrowserWindow, type Cookie, type Event as ElectronEvent } from 'electron'
import { PLATFORM_LOGIN_URL } from '@workbench/nemc-api'
import { isLoginNavigationAllowed } from './login-navigation'
import { openExternalSafely } from './security'

export type LoginSignal =
  | { type: 'cookie'; name: string; removed: boolean }
  | { type: 'navigate'; url: string }
  | { type: 'closed' }

export interface LoginWindow {
  onSignal(listener: (signal: LoginSignal) => void): void
  close(): void
}

export interface LoginWindowOptions {
  partition: string
  parent?: BrowserWindow
  title: string
}

/** 官方登录窗口：独立分区、无 preload、沙箱；用户在其中完成登录，主进程只观察 Cookie 与导航。 */
export function openLoginWindow({ partition, parent, title }: LoginWindowOptions): LoginWindow {
  const window = new BrowserWindow({
    parent,
    title,
    width: 1000,
    height: 760,
    autoHideMenuBar: true,
    webPreferences: { partition, sandbox: true, contextIsolation: true, nodeIntegration: false }
  })
  const contents = window.webContents
  const cookies = contents.session.cookies
  const listeners: ((signal: LoginSignal) => void)[] = []
  const emit = (signal: LoginSignal): void => listeners.forEach((listener) => listener(signal))
  // Electron 的回调参数为 (event, cookie, cause, removed)
  const onCookie = (...[, cookie, , removed]: [ElectronEvent, Cookie, string, boolean]): void =>
    emit({ type: 'cookie', name: cookie.name, removed })
  const guard = (event: ElectronEvent, url: string): void => {
    if (!isLoginNavigationAllowed(url)) event.preventDefault()
  }

  window.on('page-title-updated', (event) => event.preventDefault())
  contents.setWindowOpenHandler(({ url }) => {
    openExternalSafely(url)
    return { action: 'deny' }
  })
  contents.on('will-navigate', guard)
  contents.on('will-redirect', guard)
  contents.on('did-navigate', (_e, url) => emit({ type: 'navigate', url }))
  contents.on('did-navigate-in-page', (_e, url) => emit({ type: 'navigate', url }))
  cookies.on('changed', onCookie)
  window.on('closed', () => {
    cookies.removeListener('changed', onCookie)
    emit({ type: 'closed' })
  })
  void window.loadURL(PLATFORM_LOGIN_URL)

  return {
    onSignal: (listener) => void listeners.push(listener),
    close: () => {
      if (!window.isDestroyed()) window.close()
    }
  }
}
