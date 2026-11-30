/** 日志与调试窗口：独立的系统窗口，只开一个；加载同一个渲染入口的 #/tools/logs 路由。 */
import { type BrowserWindow, screen } from 'electron'
import { TOOL_ROUTES } from '../../shared/tool-routes'
import {
  debugPanelRect,
  LOG_WINDOW_MIN_HEIGHT,
  LOG_WINDOW_MIN_WIDTH,
  logWindowMinWidth,
  siderToggleRect
} from './log-window-bounds'
import type { RendererEntry } from './main-window'
import { createToolWindow, focusExisting } from './tool-window'

export interface LogWindow {
  /** 打开日志窗口；已经打开时带到前台（切换来源由事件 logs:focus 完成）。 */
  open(sourceId: string | null): void
  /**
   * 调试面板：打开时窗口向右加宽面板的宽度（右侧放不下时整体左移），收起时恢复；
   * 最大化或全屏时不改窗口，面板占用日志区域。返回是否改了窗口大小（界面据此决定是否等窗口变化）。
   */
  extend(open: boolean): boolean
  /**
   * 左侧来源栏：同步更新窗口最小宽度，并在非最大化且 resize 不为 false 时按侧栏宽度差值缩放窗口；
   * 返回是否改了窗口大小。
   */
  setSidebarCollapsed(collapsed: boolean, resize?: boolean): boolean
  /** 固定或取消固定在系统顶层，返回窗口当前实际的置顶状态。 */
  setPinned(pinned: boolean): boolean
}

const resizable = (window: BrowserWindow | null): window is BrowserWindow =>
  window !== null && !window.isDestroyed() && !window.isMaximized() && !window.isFullScreen()

function resizeForSider(window: BrowserWindow, collapsed: boolean, resize: boolean): boolean {
  const minW = logWindowMinWidth(collapsed)
  // 收起时先降最小宽再缩窗口；展开时先扩窗口再提最小宽，避免被系统二次夹紧
  if (collapsed) window.setMinimumSize(minW, LOG_WINDOW_MIN_HEIGHT)
  let resized = false
  if (resize && resizable(window)) {
    const bounds = window.getBounds()
    const area = screen.getDisplayMatching(bounds).workArea
    const next = siderToggleRect(bounds, area, collapsed)
    if (next.width !== bounds.width || next.x !== bounds.x) {
      window.setBounds({ ...bounds, ...next })
      resized = true
    }
  }
  if (!collapsed) window.setMinimumSize(minW, LOG_WINDOW_MIN_HEIGHT)
  return resized
}

/** 由组合根创建一次；窗口与面板打开前的位置只记在这里。 */
export function createLogWindow(entry: RendererEntry): LogWindow {
  let current: BrowserWindow | null = null
  /** 调试面板打开前窗口的左边位置；面板收起时恢复。 */
  let beforePanel: { x: number } | null = null
  let siderCollapsed = false

  function extend(open: boolean): boolean {
    if (!resizable(current) || open === (beforePanel !== null)) return false
    const bounds = current.getBounds()
    const area = screen.getDisplayMatching(bounds).workArea
    const next = debugPanelRect(bounds, area, {
      open,
      beforeX: beforePanel?.x ?? null,
      siderCollapsed
    })
    beforePanel = open ? { x: bounds.x } : null
    current.setBounds({ ...bounds, ...next })
    return true
  }

  return {
    open(sourceId) {
      if (focusExisting(current)) return
      current = createToolWindow(entry, {
        route: TOOL_ROUTES.logs,
        width: 1280,
        height: 820,
        minWidth: LOG_WINDOW_MIN_WIDTH,
        sourceId
      })
      current.on('closed', () => {
        current = null
        beforePanel = null
        siderCollapsed = false
      })
    },
    extend,
    setSidebarCollapsed(collapsed, resize = true) {
      if (!current || current.isDestroyed() || collapsed === siderCollapsed) return false
      siderCollapsed = collapsed
      return resizeForSider(current, collapsed, resize)
    },
    setPinned(pinned) {
      if (!current || current.isDestroyed()) return false
      current.setAlwaysOnTop(pinned, 'floating')
      return current.isAlwaysOnTop()
    }
  }
}
