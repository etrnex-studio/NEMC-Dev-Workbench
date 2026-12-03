import { describe, expect, it } from 'vitest'
import {
  computeBedrockInkOffsetY,
  computeCanvasBackingMetrics,
  TEXT_REF_SCALE,
  wrapFormattedLines
} from './canvas-paint'
import {
  measureGlyphAdvance,
  shouldSmoothGlyph,
  type DecodedGlyphSheet
} from '../rendering/glyph-atlas'
import {
  blitSharpPixelArt,
  isExactIntegerUpscale,
  resampleGlyphAlphaMask,
  resamplePatchRgba
} from '../rendering/pixel-resample'
import { parseFormattedLines } from '../rendering/text-format'

function createFakeMeasureCtx(): CanvasRenderingContext2D {
  let activeFontPx = 16
  return {
    set font(v: string) {
      const m = /(\d+(?:\.\d+)?)px/.exec(v)
      activeFontPx = m ? Number(m[1]) : 16
    },
    get font() {
      return `${activeFontPx}px sans-serif`
    },
    measureText(text: string) {
      let width = 0
      for (const ch of text) {
        width += (ch.codePointAt(0) ?? 0) > 0x7f ? activeFontPx : activeFontPx * 0.55
      }
      return { width } as TextMetrics
    }
  } as unknown as CanvasRenderingContext2D
}

describe('canvas-paint sharp pixel-grid resampling and pixel-snapped text', () => {
  it('locks canvas backing dimensions 1:1 to CSS width * DPR without fractional mismatch', () => {
    const m = computeCanvasBackingMetrics([512, 274], 1.6, 1.25)
    expect(m.dstW).toBe(Math.round(Math.round(512 * 1.6) * 1.25))
    expect(m.dstH).toBe(Math.round(Math.round(274 * 1.6) * 1.25))
    expect(m.pixelScale).toBeCloseTo(m.dstW / 512, 6)
  })

  it('clamps huge backing canvas dimensions to <= 16384 while preserving aspect ratio', () => {
    const m = computeCanvasBackingMetrics([2560, 1440], 4, 3)
    expect(m.dstW).toBeLessThanOrEqual(16384)
    expect(m.dstH).toBeLessThanOrEqual(16384)
    expect(m.dstW).toBe(16384)
    expect(m.dstH).toBe(Math.floor(16384 * (1440 / 2560)))
    expect(m.pixelScale).toBeCloseTo(m.dstW / 2560, 6)
  })

  it('keeps 100% zoom (2x -> 1x) pixel-exact with zero neighbor bleed and preserves 1px borders on downscale', () => {
    // 4x4 source (2x2 logical UI pixels: left half red, right half blue)
    const src = new Uint8Array(4 * 4 * 4)
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const i = (y * 4 + x) * 4
        src[i] = x < 2 ? 255 : 0
        src[i + 1] = 0
        src[i + 2] = x < 2 ? 0 : 255
        src[i + 3] = 255
      }
    }
    const dst = new Uint8ClampedArray(2 * 2 * 4)
    blitSharpPixelArt({ src, srcSize: [4, 4], dst, dstSize: [2, 2] })
    // Left pixel strictly pure red (zero blue bleed), right pixel strictly pure blue
    expect([dst[0], dst[1], dst[2], dst[3]]).toEqual([255, 0, 0, 255])
    expect([dst[4], dst[5], dst[6], dst[7]]).toEqual([0, 0, 255, 255])
    expect(isExactIntegerUpscale([1024, 548], [1024, 548])).toBe(true)
    expect(isExactIntegerUpscale([1024, 548], [2048, 1096])).toBe(true)
    expect(isExactIntegerUpscale([1024, 548], [819, 438])).toBe(false)
  })

  it('preserves thin glyph stroke contrast when downscaling bitmap glyph masks', () => {
    // 16x16 glyph cell with a 2px-tall horizontal bar at rows 7..8
    const alpha = new Uint8Array(16 * 16)
    for (let y = 7; y <= 8; y++) {
      for (let x = 2; x < 14; x++) alpha[y * 16 + x] = 255
    }
    const out = new Uint8ClampedArray(10 * 10 * 4)
    resampleGlyphAlphaMask({
      alpha,
      stride: 16,
      srcRect: [0, 0, 16, 16],
      dstSize: [10, 10],
      color: [40, 48, 64, 255],
      out
    })
    // Peak stroke alpha remains crisp and legible (higher than raw linear blur)
    let peakA = 0
    for (let i = 3; i < out.length; i += 4) peakA = Math.max(peakA, out[i]!)
    expect(peakA).toBeGreaterThan(200)
    expect(shouldSmoothGlyph(16, 10)).toBe(true)
    expect(shouldSmoothGlyph(16, 16)).toBe(false)
    expect(shouldSmoothGlyph(16, 32)).toBe(false)
  })

  it('keeps small-font Chinese labels on a single line in reference space independent of zoom', () => {
    const ctx = createFakeMeasureCtx()
    const samples = [
      { text: '外部来源', w: 28, fontScale: 0.7 },
      { text: '流体缓存', w: 28, fontScale: 0.7 },
      { text: '网络总线', w: 28, fontScale: 0.7 },
      { text: '过滤/名单配置', w: 46, fontScale: 0.7 }
    ]
    for (const s of samples) {
      const lines = wrapFormattedLines(ctx, parseFormattedLines(s.text, [255, 255, 255, 255]), {
        maxW: s.w * TEXT_REF_SCALE,
        fontType: 'default',
        fontPx: Math.max(4, 8 * s.fontScale * TEXT_REF_SCALE),
        stack: 'sans-serif'
      })
      expect(lines).toHaveLength(1)
    }
  })

  it('calibrates vertical ink position consistently inside Bedrock 10-unit line box across platforms', () => {
    const winOff = computeBedrockInkOffsetY({ lineBoxH: 20, inkTop: 1, inkBottom: 15 })
    const macOff = computeBedrockInkOffsetY({ lineBoxH: 20, inkTop: 3, inkBottom: 17 })
    // Rendered visual ink top (offset + inkTop) lands on the exact same pixel row
    expect(winOff + 1).toBe(macOff + 3)
    expect(winOff + 1).toBe(3)
  })

  it('keeps CJK glyph advance bounded to Bedrock 8-unit cell width and resamples tinted patches cleanly', () => {
    const mockSheet = {
      cellW: 16,
      cellH: 16,
      bounds: Array.from({ length: 256 }, () => [0, 16] as const)
    } as unknown as DecodedGlyphSheet
    expect(measureGlyphAdvance(mockSheet, 0x5916, 8)).toBe(8)

    const src = new Uint8Array(4 * 4 * 4)
    src.fill(255)
    const out = new Uint8ClampedArray(2 * 2 * 4)
    resamplePatchRgba({
      src,
      stride: 4,
      srcRect: [0, 0, 4, 4],
      dstSize: [2, 2],
      tint: [128, 64, 255, 255],
      out
    })
    expect([out[0], out[1], out[2], out[3]]).toEqual([128, 64, 255, 255])
  })
})
