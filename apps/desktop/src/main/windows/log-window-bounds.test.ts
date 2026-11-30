import { describe, expect, it } from 'vitest'
import {
  DEBUG_PANEL_WIDTH,
  LOG_SIDER_COLLAPSED_WIDTH,
  LOG_SIDER_WIDTH
} from '../../shared/dto/logs'
import {
  debugPanelRect,
  LOG_WINDOW_MIN_WIDTH,
  LOG_WINDOW_MIN_WIDTH_COLLAPSED,
  logWindowMinWidth,
  siderToggleRect
} from './log-window-bounds'

const DELTA = LOG_SIDER_WIDTH - LOG_SIDER_COLLAPSED_WIDTH

describe('log-window-bounds', () => {
  it('来源栏收起时最小宽度按侧栏宽度差值减小', () => {
    expect(logWindowMinWidth(false)).toBe(LOG_WINDOW_MIN_WIDTH)
    expect(logWindowMinWidth(true)).toBe(LOG_WINDOW_MIN_WIDTH - DELTA)
    expect(LOG_WINDOW_MIN_WIDTH_COLLAPSED).toBe(LOG_WINDOW_MIN_WIDTH - DELTA)
  })

  it('来源栏收起缩小窗口且不低于收起最小宽，展开时加宽并在贴边时整体左移', () => {
    const area = { x: 0, width: 1920 }
    expect(siderToggleRect({ x: 100, width: 1280 }, area, true)).toEqual({
      x: 100,
      width: 1280 - DELTA
    })
    expect(siderToggleRect({ x: 100, width: 720 }, area, true)).toEqual({
      x: 100,
      width: LOG_WINDOW_MIN_WIDTH_COLLAPSED
    })
    expect(siderToggleRect({ x: 1100, width: 800 }, area, false)).toEqual({
      x: 1920 - (800 + DELTA),
      width: 800 + DELTA
    })
  })

  it('调试面板收起时遵循当前侧栏状态对应的最小宽度', () => {
    const area = { x: 0, width: 1920 }
    const opened = debugPanelRect({ x: 200, width: 720 }, area, {
      open: true,
      beforeX: null,
      siderCollapsed: true
    })
    expect(opened).toEqual({ x: 200, width: 720 + DEBUG_PANEL_WIDTH })
    const closed = debugPanelRect(opened, area, {
      open: false,
      beforeX: 200,
      siderCollapsed: true
    })
    expect(closed).toEqual({ x: 200, width: 720 })
  })
})
