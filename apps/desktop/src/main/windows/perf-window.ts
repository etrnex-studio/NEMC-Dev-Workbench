/** 性能分析窗口：独立的系统窗口，只开一个；加载 #/tools/perf 路由（切换实例由事件 perf:focus 完成）。 */
import type { BrowserWindow } from 'electron'
import { TOOL_ROUTES } from '../../shared/tool-routes'
import type { RendererEntry } from './main-window'
import { createToolWindow, focusExisting } from './tool-window'

/** 由组合根创建一次，返回打开（或聚焦）窗口的函数。 */
export function createPerfWindow(entry: RendererEntry): (sourceId: string) => void {
  let current: BrowserWindow | null = null
  return (sourceId) => {
    if (focusExisting(current)) return
    current = createToolWindow(entry, {
      route: TOOL_ROUTES.perf,
      width: 1100,
      height: 760,
      minWidth: 760,
      sourceId
    })
    current.on('closed', () => void (current = null))
  }
}
