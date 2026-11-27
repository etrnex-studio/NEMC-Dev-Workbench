import { describe, expect, it } from 'vitest'
import {
  clampCrop,
  coverScale,
  initialCrop,
  MAX_ZOOM,
  outputTransform,
  rotate,
  zoomAt
} from './image-crop'

const image = { width: 2000, height: 1000 }
const frame = { width: 540, height: 150 }
const geo = { image, frame }

describe('固定比例裁剪', () => {
  it('初始状态刚好铺满裁剪框', () => {
    const s = initialCrop(image, frame)
    expect(s.scale).toBeCloseTo(0.27)
    expect(image.width * s.scale).toBeGreaterThanOrEqual(frame.width)
    expect(image.height * s.scale).toBeGreaterThanOrEqual(frame.height)
  })

  it('拖动不会露出裁剪框外的空白', () => {
    const s = clampCrop({ ...initialCrop(image, frame), x: 999, y: -999 }, image, frame)
    expect(s.x).toBe(0)
    expect(s.y).toBeCloseTo(-(1000 * 0.27 - 150) / 2)
  })

  it('缩放有上下限', () => {
    const min = coverScale(image, frame, 0)
    expect(clampCrop({ ...initialCrop(image, frame), scale: 0.01 }, image, frame).scale).toBe(min)
    expect(clampCrop({ ...initialCrop(image, frame), scale: 99 }, image, frame).scale).toBe(
      min * MAX_ZOOM
    )
  })

  it('以鼠标位置为中心缩放', () => {
    const s = zoomAt(initialCrop(image, frame), geo, { factor: 2, x: 100, y: 0 })
    expect(s.scale).toBeCloseTo(0.54)
    expect(s.x).toBeCloseTo(-100)
  })

  it('旋转 90° 后按宽高互换重新铺满', () => {
    const s = rotate(initialCrop(image, frame), geo, 1)
    expect(s.rotation).toBe(90)
    expect(s.scale).toBeCloseTo(0.54)
    expect(rotate(s, geo, -1).rotation).toBe(0)
    expect(rotate(initialCrop(image, frame), geo, -1).rotation).toBe(270)
  })

  it('输出变换按输出尺寸等比放大', () => {
    const t = outputTransform({ rotation: 0, scale: 0.27, x: 10, y: 0 }, frame, {
      width: 1080,
      height: 300
    })
    expect(t.translateX).toBe(560)
    expect(t.translateY).toBe(150)
    expect(t.scale).toBeCloseTo(0.54)
  })
})
