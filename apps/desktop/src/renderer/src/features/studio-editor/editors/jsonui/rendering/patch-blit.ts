/** 亚像素全局对齐的贴图切片绘制：保证非整数缩放下九宫格内纹素边界与上层控件零 1px 裂隙。 */
import { resamplePatchRgba, snapPixelEdge } from './pixel-resample'
import type { DecodedTexture, TextureProvider } from './scene-textures'
import type { RgbaTuple } from './text-format'

const MAX_STRIP_TEXELS = 8
const ALIGN_EPSILON = 1e-4

function hasActiveTint(tint: RgbaTuple | null): boolean {
  return Boolean(tint && (tint[0] !== 255 || tint[1] !== 255 || tint[2] !== 255))
}

function getSourceTintedCanvas(
  tex: DecodedTexture,
  spec: {
    readonly src: readonly [number, number, number, number]
    readonly tint: RgbaTuple
    readonly cache?: Pick<TextureProvider, 'getPatch' | 'storePatch'>
  }
): HTMLCanvasElement | null {
  const [sx, sy, sw, sh] = spec.src
  const key = `src|${tex.id}|${sx},${sy},${sw},${sh}|${spec.tint[0]},${spec.tint[1]},${spec.tint[2]}`
  const hit = spec.cache?.getPatch?.(key)
  if (hit) return hit
  const rgba = tex.getRgba()
  if (!rgba) return null
  const c = document.createElement('canvas')
  c.width = sw
  c.height = sh
  const pctx = c.getContext('2d')
  if (!pctx) return null
  const img = pctx.createImageData(sw, sh)
  resamplePatchRgba({
    src: rgba,
    stride: tex.width,
    srcRect: spec.src,
    dstSize: [sw, sh],
    tint: spec.tint,
    out: img.data
  })
  pctx.putImageData(img, 0, 0)
  spec.cache?.storePatch?.(key, c)
  return c
}

function buildPhasedCachedPatch(
  tex: DecodedTexture,
  spec: {
    readonly src: readonly [number, number, number, number]
    readonly dw: number
    readonly dh: number
    readonly phase: readonly [number, number, number, number]
    readonly flipX: boolean
    readonly flipY: boolean
    readonly tint: RgbaTuple | null
    readonly cache?: Pick<TextureProvider, 'getPatch' | 'storePatch'>
  }
): HTMLCanvasElement | null {
  const [sx, sy, sw, sh] = spec.src
  const [px, py, spanW, spanH] = spec.phase
  const tintKey = spec.tint ? `${spec.tint[0]},${spec.tint[1]},${spec.tint[2]}` : 'w'
  const phaseKey = `${Math.round(px * 16)},${Math.round(py * 16)},${Math.round(spanW * 16)},${Math.round(spanH * 16)}`
  const key = `${tex.id}|${sx},${sy},${sw},${sh}|${spec.dw}x${spec.dh}|${phaseKey}|${spec.flipX ? 1 : 0}${spec.flipY ? 1 : 0}|${tintKey}`
  const hit = spec.cache?.getPatch?.(key)
  if (hit) return hit
  const rgba = tex.getRgba()
  if (!rgba) return null
  const c = document.createElement('canvas')
  c.width = spec.dw
  c.height = spec.dh
  const pctx = c.getContext('2d')
  if (!pctx) return null
  const img = pctx.createImageData(spec.dw, spec.dh)
  resamplePatchRgba({
    src: rgba,
    stride: tex.width,
    srcRect: spec.src,
    dstSize: [spec.dw, spec.dh],
    phase: spec.phase,
    flipX: spec.flipX,
    flipY: spec.flipY,
    tint: spec.tint,
    out: img.data
  })
  pctx.putImageData(img, 0, 0)
  spec.cache?.storePatch?.(key, c)
  return c
}

function tintChannel(raw: number, tintVal: number | undefined): number {
  return tintVal === undefined ? raw : Math.round((raw * tintVal) / 255)
}

function fillSingleTexelRect(
  ctx: CanvasRenderingContext2D,
  tex: DecodedTexture,
  spec: {
    readonly sx: number
    readonly sy: number
    readonly rect: readonly [number, number, number, number]
    readonly tint: RgbaTuple | null
  }
): boolean {
  const rgba = tex.getRgba()
  if (!rgba) return false
  const si = (spec.sy * tex.width + spec.sx) * 4
  const a = rgba[si + 3] ?? 0
  if (a === 0) return true
  const tint = spec.tint
  const r = tintChannel(rgba[si] ?? 0, tint?.[0])
  const g = tintChannel(rgba[si + 1] ?? 0, tint?.[1])
  const b = tintChannel(rgba[si + 2] ?? 0, tint?.[2])
  ctx.fillStyle = `rgba(${r},${g},${b},${a / 255})`
  ctx.fillRect(spec.rect[0], spec.rect[1], spec.rect[2], spec.rect[3])
  return true
}

function snapGridStops(origin: number, span: number, count: number): number[] {
  const stops: number[] = new Array(count + 1)
  for (let k = 0; k <= count; k += 1) stops[k] = snapPixelEdge(origin + (k / count) * span)
  return stops
}

function drawPhasedTexelGrid(
  ctx: CanvasRenderingContext2D,
  source: { readonly canvas: HTMLCanvasElement; readonly ox: number; readonly oy: number },
  spec: {
    readonly sw: number
    readonly sh: number
    readonly floatRect: readonly [number, number, number, number]
    readonly flipX: boolean
    readonly flipY: boolean
  }
): void {
  const [fx, fy, fw, fh] = spec.floatRect
  const { sw, sh } = spec
  const xs = snapGridStops(fx, fw, sw)
  const ys = snapGridStops(fy, fh, sh)
  for (let ky = 0; ky < sh; ky += 1) {
    const y0 = ys[ky] ?? 0
    const dh = (ys[ky + 1] ?? y0) - y0
    if (dh <= 0) continue
    const sy = source.oy + (spec.flipY ? sh - 1 - ky : ky)
    for (let kx = 0; kx < sw; kx += 1) {
      const x0 = xs[kx] ?? 0
      const dw = (xs[kx + 1] ?? x0) - x0
      if (dw <= 0) continue
      const sx = source.ox + (spec.flipX ? sw - 1 - kx : kx)
      ctx.drawImage(source.canvas, sx, sy, 1, 1, x0, y0, dw, dh)
    }
  }
}

function isPhaseExactDirectBlit(spec: {
  readonly sw: number
  readonly sh: number
  readonly dw: number
  readonly dh: number
  readonly floatRect: readonly [number, number, number, number]
  readonly intOrigin: readonly [number, number]
  readonly tint: RgbaTuple | null
  readonly flipX: boolean
  readonly flipY: boolean
}): boolean {
  if (hasActiveTint(spec.tint) || spec.flipX || spec.flipY) return false
  if (spec.dw < spec.sw || spec.dh < spec.sh) return false
  if (spec.dw % spec.sw !== 0 || spec.dh % spec.sh !== 0) return false
  const [fx, fy, fw, fh] = spec.floatRect
  const [ix0, iy0] = spec.intOrigin
  return (
    Math.abs(fx - ix0) < ALIGN_EPSILON &&
    Math.abs(fy - iy0) < ALIGN_EPSILON &&
    Math.abs(fw - spec.dw) < ALIGN_EPSILON &&
    Math.abs(fh - spec.dh) < ALIGN_EPSILON
  )
}

function tryDrawSmallUpscaledStrips(
  ctx: CanvasRenderingContext2D,
  tex: DecodedTexture,
  spec: {
    readonly src: readonly [number, number, number, number]
    readonly floatRect: readonly [number, number, number, number]
    readonly flipX: boolean
    readonly flipY: boolean
    readonly activeTint: RgbaTuple | null
    readonly cache?: Pick<TextureProvider, 'getPatch' | 'storePatch'>
  }
): boolean {
  const [sx, sy, sw, sh] = spec.src
  const [, , fw, fh] = spec.floatRect
  if (fw < sw || fh < sh || sw > MAX_STRIP_TEXELS || sh > MAX_STRIP_TEXELS) return false
  const srcCanvas = spec.activeTint
    ? getSourceTintedCanvas(tex, { src: spec.src, tint: spec.activeTint, cache: spec.cache })
    : tex.canvas
  if (!srcCanvas) return true
  drawPhasedTexelGrid(
    ctx,
    { canvas: srcCanvas, ox: spec.activeTint ? 0 : sx, oy: spec.activeTint ? 0 : sy },
    { sw, sh, floatRect: spec.floatRect, flipX: spec.flipX, flipY: spec.flipY }
  )
  return true
}

function drawPatchBody(
  ctx: CanvasRenderingContext2D,
  tex: DecodedTexture,
  spec: {
    readonly src: readonly [number, number, number, number]
    readonly floatRect: readonly [number, number, number, number]
    readonly intRect: readonly [number, number, number, number]
    readonly flipX: boolean
    readonly flipY: boolean
    readonly tint: RgbaTuple | null
    readonly cache?: Pick<TextureProvider, 'getPatch' | 'storePatch'>
  }
): void {
  const [sx, sy, sw, sh] = spec.src
  const [fx, fy, fw, fh] = spec.floatRect
  const [ix0, iy0, dw, dh] = spec.intRect
  const activeTint = hasActiveTint(spec.tint) ? spec.tint : null
  if (sw === 1 && sh === 1) {
    if (fillSingleTexelRect(ctx, tex, { sx, sy, rect: spec.intRect, tint: activeTint })) return
  }
  if (
    isPhaseExactDirectBlit({
      sw,
      sh,
      dw,
      dh,
      floatRect: spec.floatRect,
      intOrigin: [ix0, iy0],
      tint: activeTint,
      flipX: spec.flipX,
      flipY: spec.flipY
    })
  ) {
    ctx.drawImage(tex.canvas, sx, sy, sw, sh, ix0, iy0, dw, dh)
    return
  }
  if (tryDrawSmallUpscaledStrips(ctx, tex, { ...spec, activeTint })) return
  const patch = buildPhasedCachedPatch(tex, {
    src: spec.src,
    dw,
    dh,
    phase: [fx - ix0, fy - iy0, fw, fh],
    flipX: spec.flipX,
    flipY: spec.flipY,
    tint: activeTint,
    cache: spec.cache
  })
  if (patch) ctx.drawImage(patch, ix0, iy0)
}

export function drawNativeImagePatch(
  ctx: CanvasRenderingContext2D,
  tex: DecodedTexture,
  spec: {
    readonly src: readonly [number, number, number, number]
    readonly dst: readonly [number, number, number, number]
    readonly flipX: boolean
    readonly flipY: boolean
    readonly tint: RgbaTuple | null
    readonly alpha: number
    readonly pixelScale: number
    readonly cache?: Pick<TextureProvider, 'getPatch' | 'storePatch'>
  }
): void {
  const fx = spec.dst[0] * spec.pixelScale
  const fy = spec.dst[1] * spec.pixelScale
  const fw = spec.dst[2] * spec.pixelScale
  const fh = spec.dst[3] * spec.pixelScale
  const ix0 = snapPixelEdge(fx)
  const iy0 = snapPixelEdge(fy)
  const dw = snapPixelEdge(fx + fw) - ix0
  const dh = snapPixelEdge(fy + fh) - iy0
  if (dw <= 0 || dh <= 0 || spec.src[2] <= 0 || spec.src[3] <= 0) return
  const tintAlpha = spec.tint ? spec.tint[3] / 255 : 1
  const prevAlpha = ctx.globalAlpha
  ctx.globalAlpha = Math.max(0, Math.min(1, spec.alpha * tintAlpha))
  ctx.imageSmoothingEnabled = false
  drawPatchBody(ctx, tex, {
    src: spec.src,
    floatRect: [fx, fy, fw, fh],
    intRect: [ix0, iy0, dw, dh],
    flipX: spec.flipX,
    flipY: spec.flipY,
    tint: spec.tint,
    cache: spec.cache
  })
  ctx.globalAlpha = prevAlpha
}
