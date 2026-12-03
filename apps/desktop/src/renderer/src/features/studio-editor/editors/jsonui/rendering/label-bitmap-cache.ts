/** 标签离线图片化渲染与 LRU 缓存：按真实墨水边界校准垂直基线，限幅离屏画布并按项目字体栈隔离。 */
import type { JsonUiSceneLabel } from '../../../../../../../shared/dto/studio-editor'
import { drawTintedGlyph, type DecodedGlyphSheet, type FontProvider } from './glyph-atlas'
import {
  computeBedrockInkOffsetY,
  measureFontInkSpan,
  releaseLabelInkCanvas,
  rgbaCss,
  sameStyle,
  shadowColorOf,
  sheetForChar,
  TEXT_REF_SCALE,
  wrapFormattedLines,
  type WrappedLine
} from './label-layout'
import { snapPixelEdge } from './pixel-resample'
import { parseFormattedLines, resolveEffectiveFontType, type FormattedChar } from './text-format'

export { computeBedrockInkOffsetY, TEXT_REF_SCALE, wrapFormattedLines }

const DEFAULT_STACK = '"Microsoft YaHei UI", "Segoe UI", sans-serif'
const MIN_NATIVE_HINT_PX = 6
const MAX_LABEL_CACHE = 128
const MAX_LABEL_BYTES = 16 * 1024 * 1024
const MAX_LABEL_CANVAS_DIM = 2048

interface LabelBitmapEntry {
  readonly canvas: HTMLCanvasElement
  readonly padX: number
  readonly padY: number
  readonly bytes: number
}

interface LabelRenderEnv {
  readonly refFontPx: number
  readonly physFontPx: number
  readonly lineBoxH: number
  readonly drawScale: number
  readonly physShadowOff: number
  readonly fontType: string
  readonly stack: string
  readonly shadow: boolean
  readonly fonts?: FontProvider
}

const labelBitmapCache = new Map<string, LabelBitmapEntry>()
let labelCacheBytes = 0
let measureCanvas: HTMLCanvasElement | null = null

function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0
  canvas.height = 0
}

export function clearLabelBitmapCache(): void {
  for (const entry of labelBitmapCache.values()) releaseCanvas(entry.canvas)
  labelBitmapCache.clear()
  labelCacheBytes = 0
  releaseLabelInkCanvas()
}

function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas')
    measureCanvas.width = 4
    measureCanvas.height = 4
  }
  return measureCanvas.getContext('2d')
}

function drawGlyphAtLine(
  ctx: CanvasRenderingContext2D,
  spec: {
    readonly sheet: DecodedGlyphSheet
    readonly fc: FormattedChar
    readonly physX: number
    readonly rowTopY: number
  },
  env: LabelRenderEnv
): void {
  const { sheet, fc, physX, rowTopY } = spec
  const cp = fc.ch.codePointAt(0) ?? 0
  const physH = Math.max(1, Math.round(env.physFontPx))
  const offsetY = computeBedrockInkOffsetY({
    lineBoxH: env.lineBoxH,
    inkTop: sheet.inkSpan[0] * physH,
    inkBottom: sheet.inkSpan[1] * physH
  })
  const drawY = rowTopY + offsetY
  if (env.shadow) {
    drawTintedGlyph(ctx, sheet, {
      codePoint: cp,
      x: physX + env.physShadowOff,
      y: drawY + env.physShadowOff,
      heightPx: physH,
      color: shadowColorOf(fc.color),
      bold: fc.bold,
      italic: fc.italic
    })
  }
  drawTintedGlyph(ctx, sheet, {
    codePoint: cp,
    x: physX,
    y: drawY,
    heightPx: physH,
    color: fc.color,
    bold: fc.bold,
    italic: fc.italic
  })
}

function drawTtfRunAtLine(
  ctx: CanvasRenderingContext2D,
  run: {
    readonly text: string
    readonly style: FormattedChar
    readonly physX: number
    readonly rowTopY: number
    readonly expectedPhysW: number
  },
  env: LabelRenderEnv
): void {
  const prefix = `${run.style.italic ? 'italic ' : ''}${run.style.bold ? 'bold ' : ''}`
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  if (env.physFontPx >= MIN_NATIVE_HINT_PX) {
    const fontCss = `${prefix}${env.physFontPx}px ${env.stack}`
    const [inkTop, inkBottom] = measureFontInkSpan(fontCss, env.physFontPx)
    const drawY =
      run.rowTopY + computeBedrockInkOffsetY({ lineBoxH: env.lineBoxH, inkTop, inkBottom })
    ctx.font = fontCss
    const actualW = ctx.measureText(run.text).width
    const maxW = actualW > run.expectedPhysW * 1.03 ? Math.ceil(run.expectedPhysW) : undefined
    if (env.shadow) {
      ctx.fillStyle = rgbaCss(shadowColorOf(run.style.color))
      ctx.fillText(run.text, run.physX + env.physShadowOff, drawY + env.physShadowOff, maxW)
    }
    ctx.fillStyle = rgbaCss(run.style.color)
    ctx.fillText(run.text, run.physX, drawY, maxW)
    return
  }
  const refFontCss = `${prefix}${env.refFontPx}px ${env.stack}`
  const [rTop, rBot] = measureFontInkSpan(refFontCss, env.refFontPx)
  const drawY =
    run.rowTopY +
    computeBedrockInkOffsetY({
      lineBoxH: env.lineBoxH,
      inkTop: rTop * env.drawScale,
      inkBottom: rBot * env.drawScale
    })
  ctx.save()
  ctx.translate(run.physX, drawY)
  ctx.scale(env.drawScale, env.drawScale)
  ctx.font = refFontCss
  if (env.shadow) {
    ctx.fillStyle = rgbaCss(shadowColorOf(run.style.color))
    ctx.fillText(run.text, TEXT_REF_SCALE, TEXT_REF_SCALE)
  }
  ctx.fillStyle = rgbaCss(run.style.color)
  ctx.fillText(run.text, 0, 0)
  ctx.restore()
}

function paintLineToBitmap(
  ctx: CanvasRenderingContext2D,
  spec: {
    readonly line: WrappedLine
    readonly refStartX: number
    readonly rowTopY: number
    readonly padX: number
  },
  env: LabelRenderEnv
): void {
  const { line, rowTopY, padX } = spec
  let refCursorX = spec.refStartX
  let i = 0
  while (i < line.chars.length) {
    const fc = line.chars[i]
    if (!fc) break
    const sheet = sheetForChar(fc.ch, env.fontType, env.fonts)
    if (sheet) {
      drawGlyphAtLine(
        ctx,
        { sheet, fc, physX: padX + Math.round(refCursorX * env.drawScale), rowTopY },
        env
      )
      refCursorX += line.widths[i] ?? 0
      i += 1
      continue
    }
    const runStartX = refCursorX
    let runText = fc.ch
    let runRefW = line.widths[i] ?? 0
    i += 1
    while (i < line.chars.length) {
      const next = line.chars[i]
      if (!next || !sameStyle(fc, next) || sheetForChar(next.ch, env.fontType, env.fonts)) break
      runText += next.ch
      runRefW += line.widths[i] ?? 0
      i += 1
    }
    drawTtfRunAtLine(
      ctx,
      {
        text: runText,
        style: fc,
        physX: padX + Math.round(runStartX * env.drawScale),
        rowTopY,
        expectedPhysW: runRefW * env.drawScale
      },
      env
    )
    refCursorX += runRefW
  }
}

function allocateLabelCanvas(
  l: JsonUiSceneLabel,
  wrapped: readonly WrappedLine[],
  metrics: { readonly pixelScale: number; readonly refLineStep: number; readonly lineBoxH: number }
): { readonly canvas: HTMLCanvasElement; readonly pad: number } {
  const drawScale = metrics.pixelScale / TEXT_REF_SCALE
  const pad = Math.max(2, Math.max(1, Math.round(metrics.pixelScale)) + 2)
  const maxLineW = wrapped.reduce((m, line) => Math.max(m, Math.ceil(line.width * drawScale)), 0)
  const boxW = Math.max(Math.ceil(l.w * metrics.pixelScale), maxLineW)
  const totalH = Math.max(
    Math.ceil(metrics.lineBoxH),
    Math.ceil(Math.max(1, wrapped.length - 1) * metrics.refLineStep * drawScale + metrics.lineBoxH)
  )
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(MAX_LABEL_CANVAS_DIM, Math.max(1, boxW + pad * 2))
  canvas.height = Math.min(MAX_LABEL_CANVAS_DIM, Math.max(1, totalH + pad * 2))
  return { canvas, pad }
}

function effectiveFontTypeOf(l: JsonUiSceneLabel, fonts?: FontProvider): string {
  return l.resolvedFontType ?? resolveEffectiveFontType(l.text, l.fontType, fonts?.hasCustomFont)
}

function buildLabelBitmap(
  l: JsonUiSceneLabel,
  opts: { readonly pixelScale: number; readonly fonts?: FontProvider }
): LabelBitmapEntry | null {
  const mctx = getMeasureCtx()
  if (!mctx) return null
  const { pixelScale, fonts } = opts
  const effectiveFontType = effectiveFontTypeOf(l, fonts)
  const refFontPx = Math.max(4, 8 * l.fontScale * TEXT_REF_SCALE)
  const stack = fonts ? fonts.resolveFontStack(effectiveFontType) : DEFAULT_STACK
  const refBoxW = l.w * TEXT_REF_SCALE
  const wrapped = wrapFormattedLines(mctx, parseFormattedLines(l.text, l.color), {
    maxW: refBoxW,
    fontType: effectiveFontType,
    fontPx: refFontPx,
    stack,
    fonts
  })
  const refLineStep = (10 * l.fontScale + l.linePadding) * TEXT_REF_SCALE
  const lineBoxH = 10 * l.fontScale * pixelScale
  const { canvas, pad } = allocateLabelCanvas(l, wrapped, { pixelScale, refLineStep, lineBoxH })
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const drawScale = pixelScale / TEXT_REF_SCALE
  const env: LabelRenderEnv = {
    refFontPx,
    physFontPx: 8 * l.fontScale * pixelScale,
    lineBoxH,
    drawScale,
    physShadowOff: Math.max(1, Math.round(pixelScale)),
    fontType: effectiveFontType,
    stack,
    shadow: l.shadow,
    fonts
  }
  for (let row = 0; row < wrapped.length; row += 1) {
    const line = wrapped[row]
    if (!line) continue
    const refStartX =
      l.align === 'center'
        ? (refBoxW - line.width) / 2
        : l.align === 'right'
          ? refBoxW - line.width
          : 0
    paintLineToBitmap(
      ctx,
      { line, refStartX, rowTopY: pad + Math.round(row * refLineStep * drawScale), padX: pad },
      env
    )
  }
  return { canvas, padX: pad, padY: pad, bytes: canvas.width * canvas.height * 4 }
}

function labelCacheKey(
  l: JsonUiSceneLabel,
  opts: {
    readonly effectiveFontType: string
    readonly pixelScale: number
    readonly fontVersion: number
    readonly stack: string
  }
): string {
  return [
    l.text,
    opts.effectiveFontType,
    opts.stack,
    l.fontScale.toFixed(3),
    l.w.toFixed(2),
    l.align,
    l.shadow ? 1 : 0,
    l.color.join(','),
    l.linePadding.toFixed(2),
    Math.round(opts.pixelScale * 100),
    opts.fontVersion
  ].join('|')
}

export function drawCachedLabelBitmap(
  ctx: CanvasRenderingContext2D,
  l: JsonUiSceneLabel,
  opts: {
    readonly pixelScale: number
    readonly fonts?: FontProvider
    readonly fontVersion?: number
  }
): void {
  const effectiveFontType = effectiveFontTypeOf(l, opts.fonts)
  const stack = opts.fonts ? opts.fonts.resolveFontStack(effectiveFontType) : DEFAULT_STACK
  const key = labelCacheKey(l, {
    effectiveFontType,
    pixelScale: opts.pixelScale,
    fontVersion: opts.fontVersion ?? 0,
    stack
  })
  let entry = labelBitmapCache.get(key)
  if (entry) {
    labelBitmapCache.delete(key)
    labelBitmapCache.set(key, entry)
  } else {
    const built = buildLabelBitmap(l, opts)
    if (!built) return
    entry = built
    labelBitmapCache.set(key, entry)
    labelCacheBytes += entry.bytes
    while (
      (labelBitmapCache.size > MAX_LABEL_CACHE || labelCacheBytes > MAX_LABEL_BYTES) &&
      labelBitmapCache.size > 1
    ) {
      const oldest = labelBitmapCache.keys().next().value
      if (oldest === undefined || oldest === key) break
      const evicted = labelBitmapCache.get(oldest)
      if (evicted) {
        releaseCanvas(evicted.canvas)
        labelCacheBytes = Math.max(0, labelCacheBytes - evicted.bytes)
      }
      labelBitmapCache.delete(oldest)
    }
  }
  ctx.save()
  if (l.clip) {
    const x0 = snapPixelEdge(l.clip[0] * opts.pixelScale)
    const y0 = snapPixelEdge(l.clip[1] * opts.pixelScale)
    const x1 = snapPixelEdge(l.clip[2] * opts.pixelScale)
    const y1 = snapPixelEdge(l.clip[3] * opts.pixelScale)
    ctx.beginPath()
    ctx.rect(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0))
    ctx.clip()
  }
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(
    entry.canvas,
    snapPixelEdge(l.x * opts.pixelScale) - entry.padX,
    snapPixelEdge(l.y * opts.pixelScale) - entry.padY
  )
  ctx.restore()
}
