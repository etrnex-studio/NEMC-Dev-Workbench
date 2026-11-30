/** 日志窗口的几何计算：最小宽度、调试面板展收与左侧来源栏收起时的窗口尺寸与屏幕边界夹紧。 */
import {
  DEBUG_PANEL_WIDTH,
  LOG_SIDER_COLLAPSED_WIDTH,
  LOG_SIDER_WIDTH
} from '../../shared/dto/logs'

export const LOG_WINDOW_MIN_WIDTH = 900
export const LOG_WINDOW_MIN_HEIGHT = 560
const SIDER_DELTA = LOG_SIDER_WIDTH - LOG_SIDER_COLLAPSED_WIDTH
export const LOG_WINDOW_MIN_WIDTH_COLLAPSED = LOG_WINDOW_MIN_WIDTH - SIDER_DELTA

export interface HorizontalRect {
  readonly x: number
  readonly width: number
}

/** 根据左侧来源栏是否收起返回日志窗口允许的最小宽度。 */
export const logWindowMinWidth = (siderCollapsed: boolean): number =>
  siderCollapsed ? LOG_WINDOW_MIN_WIDTH_COLLAPSED : LOG_WINDOW_MIN_WIDTH

const clampX = (x: number, width: number, area: HorizontalRect): number =>
  Math.max(area.x, Math.min(x, area.x + area.width - width))

/** 调试面板打开或收起时的目标横向范围；打开时若右侧放不下则整体左移。 */
export function debugPanelRect(
  bounds: HorizontalRect,
  area: HorizontalRect,
  options: { open: boolean; beforeX: number | null; siderCollapsed: boolean }
): HorizontalRect {
  if (options.open) {
    const width = Math.min(bounds.width + DEBUG_PANEL_WIDTH, area.width)
    return { x: clampX(bounds.x, width, area), width }
  }
  const width = Math.max(
    bounds.width - DEBUG_PANEL_WIDTH,
    logWindowMinWidth(options.siderCollapsed)
  )
  return { x: clampX(options.beforeX ?? bounds.x, width, area), width }
}

/** 左侧来源栏收起或展开时的目标横向范围；展开时若右侧放不下则整体左移。 */
export function siderToggleRect(
  bounds: HorizontalRect,
  area: HorizontalRect,
  collapsed: boolean
): HorizontalRect {
  if (collapsed) {
    return {
      x: bounds.x,
      width: Math.max(bounds.width - SIDER_DELTA, LOG_WINDOW_MIN_WIDTH_COLLAPSED)
    }
  }
  const width = Math.min(bounds.width + SIDER_DELTA, area.width)
  return { x: clampX(bounds.x, width, area), width }
}
