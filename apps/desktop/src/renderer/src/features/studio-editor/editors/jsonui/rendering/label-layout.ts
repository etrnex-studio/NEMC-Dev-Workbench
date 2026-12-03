/** 标签缩放无关折行与真实墨水像素边界扫描：跨平台精准对齐基岩版 10 单位行盒。 */
import { measureGlyphAdvance, type DecodedGlyphSheet, type FontProvider } from './glyph-atlas'
import {
  isGlyphFontType,
  isPuaChar,
  pageKeyForChar,
  type FormattedChar,
  type RgbaTuple
} from './text-format'

/** 文本布局与换行的固定参考倍率，避免画布缩放或极小字号触发浏览器最小字号夹逼与错误折行。 */
export const TEXT_REF_SCALE = 4
const WRAP_EPSILON_REF_PX = 0.5
const MAX_INK_CACHE = 96

export interface WrappedLine {
  readonly chars: FormattedChar[]
  readonly widths: number[]
  readonly width: number
}

const inkSpanCache = new Map<string, readonly [number, number]>()
let inkCanvas: HTMLCanvasElement | null = null

export function releaseLabelInkCanvas(): void {
  if (!inkCanvas) return
  inkCanvas.width = 0
  inkCanvas.height = 0
  inkCanvas = null
}

export function rgbaCss(color: RgbaTuple): string {
  return `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${color[3] / 255})`
}

export function shadowColorOf(color: RgbaTuple): RgbaTuple {
  return [color[0] >> 2, color[1] >> 2, color[2] >> 2, color[3]]
}

export function sameStyle(a: FormattedChar, b: FormattedChar): boolean {
  return (
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.color[0] === b.color[0] &&
    a.color[1] === b.color[1] &&
    a.color[2] === b.color[2] &&
    a.color[3] === b.color[3]
  )
}

export function sheetForChar(
  ch: string,
  fontType: string,
  fonts?: FontProvider
): DecodedGlyphSheet | null {
  if (!fonts) return null
  const cp = ch.codePointAt(0) ?? 0
  const useAtlas = isGlyphFontType(fontType) && !fonts.hasCustomFont?.(fontType)
  if (!useAtlas && !isPuaChar(cp)) return null
  const key = pageKeyForChar(cp, useAtlas ? fontType : 'unicode')
  return key ? fonts.getGlyphSheet(key) : null
}

function measureCharPx(
  ctx: CanvasRenderingContext2D,
  fc: FormattedChar,
  spec: {
    readonly fontType: string
    readonly fontPx: number
    readonly stack: string
    readonly fonts?: FontProvider
  }
): number {
  const sheet = sheetForChar(fc.ch, spec.fontType, spec.fonts)
  if (sheet) {
    const cp = fc.ch.codePointAt(0) ?? 0
    const base = measureGlyphAdvance(sheet, cp, spec.fontPx)
    return fc.bold && cp !== 0x20 ? base + spec.fontPx * 0.125 : base
  }
  ctx.font = `${fc.italic ? 'italic ' : ''}${fc.bold ? 'bold ' : ''}${spec.fontPx}px ${spec.stack}`
  return ctx.measureText(fc.ch).width
}

export function wrapFormattedLines(
  ctx: CanvasRenderingContext2D,
  lines: FormattedChar[][],
  spec: {
    readonly maxW: number
    readonly fontType: string
    readonly fontPx: number
    readonly stack: string
    readonly fonts?: FontProvider
  }
): WrappedLine[] {
  const out: WrappedLine[] = []
  for (const rawLine of lines) {
    if (rawLine.length === 0) {
      out.push({ chars: [], widths: [], width: 0 })
      continue
    }
    let cur: FormattedChar[] = []
    let widths: number[] = []
    let curW = 0
    for (const fc of rawLine) {
      const cw = measureCharPx(ctx, fc, spec)
      if (spec.maxW > 0 && cur.length > 0 && curW + cw > spec.maxW + WRAP_EPSILON_REF_PX) {
        out.push({ chars: cur, widths, width: curW })
        cur = [fc]
        widths = [cw]
        curW = cw
      } else {
        cur.push(fc)
        widths.push(cw)
        curW += cw
      }
    }
    if (cur.length > 0) out.push({ chars: cur, widths, width: curW })
  }
  return out
}

/** 计算给定真实墨水顶底与 Bedrock 10 单位行盒高时的精准绘制 Y 偏移（跨平台一致，无操作系统硬编码）。 */
export function computeBedrockInkOffsetY(spec: {
  readonly lineBoxH: number
  readonly inkTop: number
  readonly inkBottom: number
}): number {
  const inkH = Math.max(1, spec.inkBottom - spec.inkTop)
  const targetInkTop = (spec.lineBoxH - inkH) / 2
  return Math.round(targetInkTop - spec.inkTop)
}

function rowHasAlpha(data: Uint8ClampedArray, rowOffset: number, width: number): boolean {
  for (let x = 0; x < width; x += 1) {
    if ((data[(rowOffset + x) * 4 + 3] ?? 0) > 20) return true
  }
  return false
}

function scanInkRows(
  data: Uint8ClampedArray,
  w: number,
  h: number
): readonly [number, number] | null {
  let top = -1
  let bottom = -1
  for (let y = 0; y < h; y += 1) {
    if (!rowHasAlpha(data, y * w, w)) continue
    if (top < 0) top = y
    bottom = y
  }
  return top >= 0 ? [top, bottom + 1] : null
}

export function measureFontInkSpan(fontCss: string, fontPx: number): readonly [number, number] {
  const key = `${fontCss}|${Math.round(fontPx * 4)}`
  const hit = inkSpanCache.get(key)
  if (hit) return hit
  const size = Math.max(24, Math.ceil(fontPx * 2.4))
  if (!inkCanvas) inkCanvas = document.createElement('canvas')
  if (inkCanvas.width < size * 2) inkCanvas.width = size * 2
  if (inkCanvas.height < size) inkCanvas.height = size
  const ctx = inkCanvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return [0, fontPx]
  ctx.clearRect(0, 0, size * 2, size)
  ctx.font = fontCss
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#ffffff'
  ctx.fillText('国Hg', 2, 0)
  const img = ctx.getImageData(0, 0, size * 2, size)
  const span: readonly [number, number] = scanInkRows(img.data, size * 2, size) ?? [0, fontPx]
  if (inkSpanCache.size >= MAX_INK_CACHE) {
    const oldest = inkSpanCache.keys().next().value
    if (oldest !== undefined) inkSpanCache.delete(oldest)
  }
  inkSpanCache.set(key, span)
  return span
}
