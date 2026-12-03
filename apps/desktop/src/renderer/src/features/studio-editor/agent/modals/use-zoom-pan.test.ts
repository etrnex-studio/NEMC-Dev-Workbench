/** 通用预览画布缩放与平移计算单测：覆盖边界夹紧、自适应缩放与光标缩放平移不变量。 */
import { describe, expect, it } from 'vitest'
import { clampZoomPct, computeFitZoomPct, useZoomPan } from './use-zoom-pan'

describe('useZoomPan', () => {
  it('clamps zoom values and computes fit-to-box percentages safely', () => {
    expect(clampZoomPct(10)).toBe(25)
    expect(clampZoomPct(999)).toBe(500)
    expect(clampZoomPct(Number.NaN)).toBe(100)
    expect(computeFitZoomPct({ width: 480, height: 270 }, { width: 516, height: 396 })).toBe(108)
    expect(
      computeFitZoomPct({ width: 200, height: 100 }, { width: 800, height: 600 }, { cap: 2 })
    ).toBe(200)
  })

  it('zooms on Ctrl+wheel and ignores plain wheel without Ctrl/Meta', () => {
    const zp = useZoomPan({ initialZoom: 100 })
    let prevented = false
    zp.onWheel({
      ctrlKey: false,
      metaKey: false,
      deltaY: -100,
      preventDefault: () => {
        prevented = true
      }
    } as unknown as WheelEvent)
    expect(prevented).toBe(false)
    expect(zp.zoomPct.value).toBe(100)

    zp.onWheel({
      ctrlKey: true,
      metaKey: false,
      deltaY: -100,
      clientX: 200,
      clientY: 150,
      currentTarget: {
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 })
      },
      preventDefault: () => {
        prevented = true
      }
    } as unknown as WheelEvent)
    expect(prevented).toBe(true)
    expect(zp.zoomPct.value).toBeGreaterThan(100)

    zp.resetView(100)
    expect(zp.zoomPct.value).toBe(100)
    expect(zp.panX.value).toBe(0)
    expect(zp.panY.value).toBe(0)
  })
})
