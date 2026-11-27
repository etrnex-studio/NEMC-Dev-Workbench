/**
 * 自绘标题栏的高度与各主题的原生窗口配色，主进程与渲染进程共用（bg-base / bg-panel / text 三个 token 取自这里）。
 * 主进程用它设置窗口底色与控制按钮覆盖层，渲染进程用它设置标题栏高度，两边因此不会错位。
 */
import type { ThemeName } from './theme'

interface ChromeColors {
  readonly titleBarColor: string
  readonly symbolColor: string
  readonly backgroundColor: string
}

export const WINDOW_CHROME = {
  titleBarHeight: 40,
  colors: {
    dark: { titleBarColor: '#1b1d21', symbolColor: '#d7dae0', backgroundColor: '#22252a' },
    light: { titleBarColor: '#eceef1', symbolColor: '#1e2228', backgroundColor: '#f6f7f9' },
    moss: { titleBarColor: '#1c211e', symbolColor: '#dcd6c4', backgroundColor: '#232925' }
  }
} as const satisfies {
  titleBarHeight: number
  colors: Readonly<Record<ThemeName, ChromeColors>>
}
