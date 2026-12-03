/** MODPC 游戏 Unicode 图集（default8 / ascii_sga / glyph_XX）解码、比例字宽扫描与像素对齐锐利绘制。 */
import type { StudioGlyphSheetAsset } from '../../../../../../../shared/dto/studio-editor'
import { resampleGlyphAlphaMask } from './pixel-resample'
import type { RgbaTuple } from './text-format'

export interface FontProvider {
  readonly resolveFontStack: (fontType: string) => string
  readonly getGlyphSheet: (page: string) => DecodedGlyphSheet | null
}

export interface DecodedGlyphSheet {
  readonly canvas: HTMLCanvasElement
  readonly width: number
  readonly cellW: number
  readonly cellH: number
  readonly alpha: Uint8Array
  readonly bounds: ReadonlyArray<readonly [number, number]>
  readonly inkSpan: readonly [number, number]
}

function columnHasInk(
  data: Uint8ClampedArray,
  stride: number,
  colSpec: { readonly x: number; readonly y0: number; readonly h: number }
): boolean {
  for (let ly = 0; ly < colSpec.h; ly += 1) {
    if ((data[((colSpec.y0 + ly) * stride + colSpec.x) * 4 + 3] ?? 0) > 12) return true
  }
  return false
}

function scanCellBounds(
  data: Uint8ClampedArray,
  stride: number,
  cell: { readonly col: number; readonly row: number; readonly w: number; readonly h: number }
): readonly [number, number] {
  const x0 = cell.col * cell.w
  const y0 = cell.row * cell.h
  let minX = cell.w
  let maxX = -1
  for (let lx = 0; lx < cell.w; lx += 1) {
    if (!columnHasInk(data, stride, { x: x0 + lx, y0, h: cell.h })) continue
    if (lx < minX) minX = lx
    if (lx > maxX) maxX = lx
  }
  return maxX >= minX ? [minX, maxX - minX + 1] : [0, Math.max(2, Math.round(cell.w * 0.4))]
}

function extractAlphaChannel(data: Uint8ClampedArray, pixelCount: number): Uint8Array {
  const alpha = new Uint8Array(pixelCount)
  for (let i = 0; i < pixelCount; i += 1) alpha[i] = data[i * 4 + 3] ?? 0
  return alpha
}

function scanSheetInkSpan(
  alpha: Uint8Array,
  width: number,
  cellH: number
): readonly [number, number] {
  const rowHits = new Uint32Array(cellH)
  const height = Math.floor(alpha.length / Math.max(1, width))
  for (let y = 0; y < height; y += 1) {
    const ly = y % cellH
    const rowStart = y * width
    for (let x = 0; x < width; x += 1) {
      if ((alpha[rowStart + x] ?? 0) > 32) rowHits[ly] = (rowHits[ly] ?? 0) + 1
    }
  }
  let top = 0
  while (top < cellH - 1 && (rowHits[top] ?? 0) === 0) top += 1
  let bottom = cellH - 1
  while (bottom > top && (rowHits[bottom] ?? 0) === 0) bottom -= 1
  return [top / cellH, (bottom + 1) / cellH]
}

export async function decodeGlyphSheet(
  asset: StudioGlyphSheetAsset
): Promise<DecodedGlyphSheet | null> {
  try {
    const bitmap = await createImageBitmap(
      new Blob([asset.bytes as BlobPart], { type: 'image/png' })
    )
    const canvas = document.createElement('canvas')
    let ctx: CanvasRenderingContext2D | null = null
    try {
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      ctx = canvas.getContext('2d')
      if (!ctx) return null
      ctx.drawImage(bitmap, 0, 0)
    } finally {
      bitmap.close()
    }
    const cellW = Math.max(1, Math.floor(canvas.width / 16))
    const cellH = Math.max(1, Math.floor(canvas.height / 16))
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const bounds: Array<readonly [number, number]> = []
    for (let row = 0; row < 16; row += 1) {
      for (let col = 0; col < 16; col += 1) {
        bounds.push(scanCellBounds(img.data, canvas.width, { col, row, w: cellW, h: cellH }))
      }
    }
    const alpha = extractAlphaChannel(img.data, canvas.width * canvas.height)
    const inkSpan = scanSheetInkSpan(alpha, canvas.width, cellH)
    return { canvas, width: canvas.width, cellW, cellH, alpha, bounds, inkSpan }
  } catch {
    return null
  }
}

let tintCanvas: HTMLCanvasElement | null = null

export function releaseGlyphTintCanvas(): void {
  if (!tintCanvas) return
  tintCanvas.width = 0
  tintCanvas.height = 0
  tintCanvas = null
}

function getTintCtx(w: number, h: number): CanvasRenderingContext2D | null {
  if (!tintCanvas) tintCanvas = document.createElement('canvas')
  if (tintCanvas.width < w) tintCanvas.width = w
  if (tintCanvas.height < h) tintCanvas.height = h
  return tintCanvas.getContext('2d')
}

export function measureGlyphAdvance(
  sheet: DecodedGlyphSheet,
  codePoint: number,
  heightPx: number
): number {
  if (codePoint === 0x20) return heightPx * 0.45
  const idx = codePoint & 0xff
  const [, trimW] = sheet.bounds[idx] ?? [0, Math.round(sheet.cellW * 0.5)]
  if (sheet.cellH <= 8) return ((trimW + 1) / sheet.cellH) * heightPx
  return Math.min(heightPx, (trimW / sheet.cellH) * heightPx + heightPx * 0.04)
}

export function shouldSmoothGlyph(cellH: number, effectiveHeightPx: number): boolean {
  const physH = Math.max(1, Math.round(effectiveHeightPx))
  if (physH < cellH) return true
  return physH % cellH !== 0
}

function renderExactTintedCell(
  sheet: DecodedGlyphSheet,
  idx: number,
  color: RgbaTuple
): number | null {
  const col = idx & 0x0f
  const row = (idx >> 4) & 0x0f
  const [minX, trimW] = sheet.bounds[idx] ?? [0, sheet.cellW]
  const tctx = getTintCtx(trimW, sheet.cellH)
  if (!tctx || !tintCanvas) return null
  tctx.globalCompositeOperation = 'source-over'
  tctx.clearRect(0, 0, trimW, sheet.cellH)
  tctx.drawImage(
    sheet.canvas,
    col * sheet.cellW + minX,
    row * sheet.cellH,
    trimW,
    sheet.cellH,
    0,
    0,
    trimW,
    sheet.cellH
  )
  tctx.globalCompositeOperation = 'source-in'
  tctx.fillStyle = `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${color[3] / 255})`
  tctx.fillRect(0, 0, trimW, sheet.cellH)
  return trimW
}

function renderResampledGlyphCell(
  sheet: DecodedGlyphSheet,
  spec: {
    readonly idx: number
    readonly dstW: number
    readonly dstH: number
    readonly color: RgbaTuple
  }
): boolean {
  const col = spec.idx & 0x0f
  const row = (spec.idx >> 4) & 0x0f
  const [minX, trimW] = sheet.bounds[spec.idx] ?? [0, sheet.cellW]
  const tctx = getTintCtx(spec.dstW, spec.dstH)
  if (!tctx || !tintCanvas) return false
  const img = tctx.createImageData(spec.dstW, spec.dstH)
  resampleGlyphAlphaMask({
    alpha: sheet.alpha,
    stride: sheet.width,
    srcRect: [col * sheet.cellW + minX, row * sheet.cellH, trimW, sheet.cellH],
    dstSize: [spec.dstW, spec.dstH],
    color: spec.color,
    out: img.data
  })
  tctx.putImageData(img, 0, 0)
  return true
}

function stampGlyphQuad(
  ctx: CanvasRenderingContext2D,
  spec: {
    readonly srcW: number
    readonly srcH: number
    readonly x: number
    readonly y: number
    readonly dstW: number
    readonly dstH: number
    readonly bold: boolean
    readonly italic: boolean
  }
): void {
  if (!tintCanvas) return
  ctx.save()
  ctx.imageSmoothingEnabled = spec.italic
  if (spec.italic) {
    ctx.imageSmoothingQuality = 'low'
    ctx.transform(1, 0, -0.2, 1, spec.y * 0.2, 0)
  }
  ctx.drawImage(tintCanvas, 0, 0, spec.srcW, spec.srcH, spec.x, spec.y, spec.dstW, spec.dstH)
  if (spec.bold) {
    const boldOff = Math.max(1, Math.round(spec.dstH * 0.08))
    ctx.drawImage(
      tintCanvas,
      0,
      0,
      spec.srcW,
      spec.srcH,
      spec.x + boldOff,
      spec.y,
      spec.dstW,
      spec.dstH
    )
  }
  ctx.restore()
}

/** 在物理像素坐标系下绘制像素对齐的着色图集字形：整数倍放大直出点阵，缩小/非整数采用精确盒覆盖保对比度重采样。 */
export function drawTintedGlyph(
  ctx: CanvasRenderingContext2D,
  sheet: DecodedGlyphSheet,
  opts: {
    readonly codePoint: number
    readonly x: number
    readonly y: number
    readonly heightPx: number
    readonly color: RgbaTuple
    readonly bold: boolean
    readonly italic: boolean
  }
): number {
  const { codePoint, color, bold, italic } = opts
  const adv = measureGlyphAdvance(sheet, codePoint, opts.heightPx)
  if (codePoint === 0x20) return adv
  const idx = codePoint & 0xff
  const [, trimW] = sheet.bounds[idx] ?? [0, sheet.cellW]
  const physX = Math.round(opts.x)
  const physY = Math.round(opts.y)
  const physH = Math.max(1, Math.round(opts.heightPx))
  const physW = Math.max(1, Math.round((trimW / sheet.cellH) * physH))
  if (!shouldSmoothGlyph(sheet.cellH, physH) && physW % trimW === 0) {
    const exactW = renderExactTintedCell(sheet, idx, color)
    if (exactW === null) return adv
    stampGlyphQuad(ctx, {
      srcW: exactW,
      srcH: sheet.cellH,
      x: physX,
      y: physY,
      dstW: physW,
      dstH: physH,
      bold,
      italic
    })
    return adv
  }
  if (!renderResampledGlyphCell(sheet, { idx, dstW: physW, dstH: physH, color })) return adv
  stampGlyphQuad(ctx, {
    srcW: physW,
    srcH: physH,
    x: physX,
    y: physY,
    dstW: physW,
    dstH: physH,
    bold,
    italic
  })
  return adv
}
