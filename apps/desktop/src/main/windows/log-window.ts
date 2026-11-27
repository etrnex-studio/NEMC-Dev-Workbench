/** 日志与调试窗口：独立的系统窗口，只开一个；加载同一个渲染入口的 #/tools/logs 路由。 */
import { type BrowserWindow, screen } from 'electron'
import { DEBUG_PANEL_WIDTH } from '../../shared/dto/logs'
import { TOOL_ROUTES } from '../../shared/tool-routes'
import type { RendererEntry } from './main-window'
import { createToolWindow, focusExisting } from './tool-window'

const MIN_WIDTH = 900

export interface LogWindow {
  /** 打开日志窗口；已经打开时带到前台（切换来源由事件 logs:focus 完成）。 */
  open(sourceId: string | null): void
  /**
   * 调试面板：打开时窗口向右加宽面板的宽度（右侧放不下时整体左移），收起时恢复；
   * 最大化或全屏时不改窗口，面板占用日志区域。返回是否改了窗口大小（界面据此决定是否等窗口变化）。
   */
  extend(open: boolean): boolean
}

/** 由组合根创建一次；窗口与面板打开前的位置只记在这里。 */
export function createLogWindow(entry: RendererEntry): LogWindow {
  let current: BrowserWindow | null = null
  /** 调试面板打开前窗口的左边位置；面板收起时恢复。 */
  let beforePanel: { x: number } | null = null

  function extend(open: boolean): boolean {
    const window = current
    if (!window || window.isDestroyed() || window.isMaximized() || window.isFullScreen())
      return false
    if (open === (beforePanel !== null)) return false
    const bounds = window.getBounds()
    if (open) {
      const area = screen.getDisplayMatching(bounds).workArea
      const width = Math.min(bounds.width + DEBUG_PANEL_WIDTH, area.width)
      const x = Math.max(area.x, Math.min(bounds.x, area.x + area.width - width))
      beforePanel = { x: bounds.x }
      window.setBounds({ ...bounds, x, width })
      return true
    }
    const width = Math.max(bounds.width - DEBUG_PANEL_WIDTH, MIN_WIDTH)
    window.setBounds({ ...bounds, x: beforePanel?.x ?? bounds.x, width })
    beforePanel = null
    return true
  }

  return {
    open(sourceId) {
      if (focusExisting(current)) return
      current = createToolWindow(entry, {
        route: TOOL_ROUTES.logs,
        width: 1280,
        height: 820,
        minWidth: MIN_WIDTH,
        sourceId
      })
      current.on('closed', () => {
        current = null
        beforePanel = null
      })
    },
    extend
  }
}
