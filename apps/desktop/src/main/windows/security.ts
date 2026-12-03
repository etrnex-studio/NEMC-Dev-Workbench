/**
 * 窗口与网页内容的安全策略（docs/architecture/overview.md §5）。
 */
import { join } from 'node:path'
import { app, Menu, session, shell, type WebContents, type WebPreferences } from 'electron'

/**
 * 应用窗口共用的网页偏好：隔离、沙箱、不开放 Node，只经 preload 的白名单通信。
 * spellcheck 是唯一可调的项（日志与代码窗口关闭，否则标识符会被标红）。
 */
export function secureWebPreferences(options: { spellcheck?: boolean } = {}): WebPreferences {
  return {
    preload: join(__dirname, '../preload/index.js'),
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    webSecurity: true,
    devTools: !app.isPackaged,
    spellcheck: options.spellcheck ?? false
  }
}

/** 只允许用系统浏览器打开 https 外链；返回是否已打开。 */
export function openExternalSafely(url: string): boolean {
  try {
    if (new URL(url).protocol !== 'https:') return false
  } catch {
    return false
  }
  void shell.openExternal(url)
  return true
}

/** 禁止新开窗口与跳转到应用以外的页面；外链交给系统浏览器。 */
export function hardenWebContents(
  contents: WebContents,
  isTrusted: (url: string) => boolean
): void {
  contents.setWindowOpenHandler(({ url }) => {
    openExternalSafely(url)
    return { action: 'deny' }
  })
  const blockUntrusted = (event: Electron.Event, url: string): void => {
    if (isTrusted(url)) return
    event.preventDefault()
    openExternalSafely(url)
  }
  contents.on('will-navigate', blockUntrusted)
  contents.on('will-redirect', blockUntrusted)
}

/** 页面能用的权限：只有写剪贴板（复制日志、邀请链接）。 */
const ALLOWED_PERMISSIONS: ReadonlySet<string> = new Set(['clipboard-sanitized-write'])

/** 打包后不留默认菜单（其中有打开开发者工具的快捷键）；macOS 保留编辑菜单，复制粘贴才能用。 */
function installMenu(): void {
  if (!app.isPackaged) return
  const mac = Menu.buildFromTemplate([
    { role: 'appMenu' },
    { role: 'editMenu' },
    { role: 'windowMenu' }
  ])
  Menu.setApplicationMenu(process.platform === 'darwin' ? mac : null)
}

/** 全局策略：权限请求与检查只放行写剪贴板，拒绝 webview；平台登录窗口另有自己的策略。 */
export function installGlobalSecurity(): void {
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) =>
    callback(ALLOWED_PERMISSIONS.has(permission))
  )
  session.defaultSession.setPermissionCheckHandler((_contents, permission) =>
    ALLOWED_PERMISSIONS.has(permission)
  )
  installMenu()
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })
}
