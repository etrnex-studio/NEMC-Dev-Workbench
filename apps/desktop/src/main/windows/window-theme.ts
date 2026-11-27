/** 应用窗口的原生配色（窗口底色、标题栏覆盖层）随界面主题切换；跟随系统时监听系统深浅色。 */
import { nativeTheme, type BrowserWindow, type BrowserWindowConstructorOptions } from 'electron'
import { resolveTheme, type ThemePreference } from '../../shared/theme'
import { WINDOW_CHROME } from '../../shared/window-chrome'

let preference: ThemePreference = 'dark'
const windows = new Set<BrowserWindow>()

const colors = () => WINDOW_CHROME.colors[resolveTheme(preference, nativeTheme.shouldUseDarkColors)]

function overlay() {
  const { titleBarColor, symbolColor } = colors()
  return { color: titleBarColor, symbolColor, height: WINDOW_CHROME.titleBarHeight }
}

type ChromeOptions = Pick<
  BrowserWindowConstructorOptions,
  'backgroundColor' | 'titleBarStyle' | 'titleBarOverlay'
>

/** 新窗口的配色：自绘标题栏，右侧保留系统原生的窗口控制按钮（ADR-0007）。 */
export function chromeOptions(): ChromeOptions {
  return {
    backgroundColor: colors().backgroundColor,
    titleBarStyle: 'hidden',
    titleBarOverlay: overlay()
  }
}

/** 登记使用自绘标题栏的窗口，切换主题时一起换色。 */
export function trackChrome(window: BrowserWindow): void {
  windows.add(window)
  window.once('closed', () => windows.delete(window))
}

function repaint(): void {
  for (const window of windows) {
    if (window.isDestroyed()) continue
    window.setBackgroundColor(colors().backgroundColor)
    // 覆盖层只在 Windows 与 Linux 上可以修改
    if (process.platform !== 'darwin') window.setTitleBarOverlay(overlay())
  }
}

/** 切换主题；偏好没变时不做事。 */
export function setWindowTheme(next: ThemePreference): void {
  if (next === preference) return
  preference = next
  repaint()
}

/** 启动时按保存的主题初始化；跟随系统时，系统深浅色变化后重新换色。 */
export function initWindowTheme(initial: ThemePreference): void {
  preference = initial
  nativeTheme.on('updated', () => {
    if (preference === 'system') repaint()
  })
}
