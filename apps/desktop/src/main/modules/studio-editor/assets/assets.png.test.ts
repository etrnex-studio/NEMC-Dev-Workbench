/** RGBA 转 PNG 编码与 2x RENDER_SCALE 物理像素尺寸解析、裁剪单测。 */
import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { cropRgbaRect } from '../mockup'
import {
  encodeRgbaToPng,
  encodeRgbaToPngAsync,
  encodeSceneRgbaToPng,
  resolveRgbaDimensions
} from './assets.png'

function parsePngHeader(png: Buffer): {
  readonly width: number
  readonly height: number
  readonly idat: Buffer
} {
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  const ihdrLen = png.readUInt32BE(8)
  expect(ihdrLen).toBe(13)
  expect(png.subarray(12, 16).toString('ascii')).toBe('IHDR')
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  const idatOffset = 8 + 12 + ihdrLen
  const idatLen = png.readUInt32BE(idatOffset)
  expect(png.subarray(idatOffset + 4, idatOffset + 8).toString('ascii')).toBe('IDAT')
  const idat = png.subarray(idatOffset + 8, idatOffset + 8 + idatLen)
  return { width, height, idat }
}

describe('studio-editor PNG encoding with RENDER_SCALE', () => {
  it('encodes 2x RENDER_SCALE RGBA buffer using physical pixel dimensions without row stride tearing', () => {
    const logicalW = 10
    const logicalH = 6
    const scale = 2
    const physW = logicalW * scale
    const physH = logicalH * scale
    const rgba = new Uint8Array(physW * physH * 4)
    for (let y = 0; y < physH; y++) {
      for (let x = 0; x < physW; x++) {
        const idx = (y * physW + x) * 4
        rgba[idx] = x * 10
        rgba[idx + 1] = y * 20
        rgba[idx + 2] = 99
        rgba[idx + 3] = 255
      }
    }

    const png = encodeSceneRgbaToPng(rgba, { width: logicalW, height: logicalH, scale })
    const { width, height, idat } = parsePngHeader(png)
    expect(width).toBe(physW)
    expect(height).toBe(physH)

    const raw = inflateSync(idat)
    const stride = physW * 4
    expect(raw.byteLength).toBe((stride + 1) * physH)
    const lastRowOffset = (physH - 1) * (stride + 1) + 1
    const lastPixelOffset = lastRowOffset + (physW - 1) * 4
    expect(raw[lastPixelOffset]).toBe((physW - 1) * 10)
    expect(raw[lastPixelOffset + 1]).toBe((physH - 1) * 20)
    expect(raw[lastPixelOffset + 2]).toBe(99)
    expect(raw[lastPixelOffset + 3]).toBe(255)
  })

  it('safely falls back to 1x logical dimensions when buffer matches 1x size', () => {
    const rgba = new Uint8Array(8 * 4 * 4).fill(200)
    expect(resolveRgbaDimensions(rgba, { width: 8, height: 4, scale: 2 })).toEqual({
      width: 8,
      height: 4,
      scale: 1
    })
    const png = encodeSceneRgbaToPng(rgba, { width: 8, height: 4, scale: 2 })
    const header = parsePngHeader(png)
    expect(header.width).toBe(8)
    expect(header.height).toBe(4)
  })

  it('validates rgba byteLength and supports async PNG compression', async () => {
    expect(() => encodeRgbaToPng(new Uint8Array(4), 4, 4)).toThrow(RangeError)
    const rgba = new Uint8Array(4 * 4 * 4).fill(128)
    const png = await encodeRgbaToPngAsync(rgba, 4, 4)
    const header = parsePngHeader(png)
    expect(header.width).toBe(4)
    expect(header.height).toBe(4)
  })

  it('crops logical rects accurately on 2x RENDER_SCALE buffers', () => {
    const logicalW = 16
    const logicalH = 12
    const scale = 2
    const physW = logicalW * scale
    const physH = logicalH * scale
    const rgba = new Uint8Array(physW * physH * 4)
    for (let y = 6; y < 14; y++) {
      for (let x = 8; x < 20; x++) {
        const idx = (y * physW + x) * 4
        rgba[idx] = 12
        rgba[idx + 1] = 34
        rgba[idx + 2] = 56
        rgba[idx + 3] = 255
      }
    }

    const cropped = cropRgbaRect(rgba, { width: logicalW, height: logicalH, scale }, [4, 3, 6, 4])
    expect(cropped).not.toBeNull()
    expect(cropped!.width).toBe(12)
    expect(cropped!.height).toBe(8)
    expect(cropped!.rgba[0]).toBe(12)
    expect(cropped!.rgba[1]).toBe(34)
    expect(cropped!.rgba[2]).toBe(56)
    const last = cropped!.rgba.length - 4
    expect(cropped!.rgba[last]).toBe(12)
    expect(cropped!.rgba[last + 1]).toBe(34)
    expect(cropped!.rgba[last + 2]).toBe(56)

    const png = encodeRgbaToPng(cropped!.rgba, cropped!.width, cropped!.height)
    const header = parsePngHeader(png)
    expect(header.width).toBe(12)
    expect(header.height).toBe(8)
  })
})
