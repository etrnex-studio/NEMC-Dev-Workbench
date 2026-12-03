/** 像素对齐锐利重采样：可分离精确盒覆盖缩放（无宽核模糊）与字图集对比度保持重采样。 */
import type { RgbaTuple } from './text-format'

interface AxisTap {
  readonly start: number
  readonly end: number
  readonly invLen: number
  readonly x0: number
  readonly x1: number
}

const BG_R = 20
const BG_G = 22
const BG_B = 26

const MAX_RETAINED_SCRATCH_FLOATS = 1_048_576
let scratchRowBuf = new Float32Array(0)

function ensureScratch(len: number): Float32Array {
  if (scratchRowBuf.length < len) scratchRowBuf = new Float32Array(len)
  return scratchRowBuf
}

export function releaseResampleScratch(): void {
  if (scratchRowBuf.length > 0) scratchRowBuf = new Float32Array(0)
}

export function snapPixelEdge(v: number): number {
  return Math.ceil(v - 0.5)
}

export function isExactIntegerUpscale(
  src: readonly [number, number],
  dst: readonly [number, number]
): boolean {
  const [sw, sh] = src
  const [dw, dh] = dst
  return dw >= sw && dh >= sh && dw % sw === 0 && dh % sh === 0
}

function buildAxisTaps(
  srcLen: number,
  dstLen: number,
  phase?: readonly [number, number]
): AxisTap[] {
  const taps: AxisTap[] = new Array(dstLen)
  const off = phase ? phase[0] : 0
  const span = phase && phase[1] > 0 ? phase[1] : dstLen
  const scale = srcLen / span
  for (let i = 0; i < dstLen; i += 1) {
    const x0 = Math.max(0, Math.min(srcLen, (i - off) * scale))
    const x1 = Math.max(x0, Math.min(srcLen, (i + 1 - off) * scale))
    const start = Math.floor(x0)
    const end = Math.min(srcLen, Math.max(start + 1, Math.ceil(x1)))
    const len = x1 - x0
    taps[i] = { start, end, invLen: len > 0 ? 1 / len : 1, x0, x1 }
  }
  return taps
}

function sampleHorizontalRow(spec: {
  readonly src: Uint8Array
  readonly rowOffset: number
  readonly taps: readonly AxisTap[]
  readonly out: Float32Array
  readonly outOffset: number
}): void {
  const { src, rowOffset, taps, out, outOffset } = spec
  const dw = taps.length
  for (let dx = 0; dx < dw; dx += 1) {
    const t = taps[dx]
    if (!t) continue
    let r = 0
    let g = 0
    let b = 0
    let a = 0
    for (let sx = t.start; sx < t.end; sx += 1) {
      const w = Math.min(sx + 1, t.x1) - Math.max(sx, t.x0)
      const si = (rowOffset + sx) * 4
      const wa = w * (src[si + 3] ?? 0)
      r += (src[si] ?? 0) * wa
      g += (src[si + 1] ?? 0) * wa
      b += (src[si + 2] ?? 0) * wa
      a += wa
    }
    const oi = (outOffset + dx) * 4
    out[oi] = r * t.invLen
    out[oi + 1] = g * t.invLen
    out[oi + 2] = b * t.invLen
    out[oi + 3] = a * t.invLen
  }
}

function writeVerticalRow(spec: {
  readonly mid: Float32Array
  readonly dw: number
  readonly ty: AxisTap
  readonly dst: Uint8ClampedArray
  readonly dstRowOffset: number
}): void {
  const { mid, dw, ty, dst, dstRowOffset } = spec
  for (let dx = 0; dx < dw; dx += 1) {
    let r = 0
    let g = 0
    let b = 0
    let a = 0
    for (let sy = ty.start; sy < ty.end; sy += 1) {
      const w = Math.min(sy + 1, ty.x1) - Math.max(sy, ty.x0)
      const mi = (sy * dw + dx) * 4
      r += (mid[mi] ?? 0) * w
      g += (mid[mi + 1] ?? 0) * w
      b += (mid[mi + 2] ?? 0) * w
      a += (mid[mi + 3] ?? 0) * w
    }
    const di = (dstRowOffset + dx) * 4
    const alpha = Math.max(0, Math.min(255, a * ty.invLen))
    if (alpha <= 0.5) {
      dst[di] = BG_R
      dst[di + 1] = BG_G
      dst[di + 2] = BG_B
      dst[di + 3] = 255
      continue
    }
    const fgA = alpha / 255
    const invA = 1 - fgA
    const fgR = r / a
    const fgG = g / a
    const fgB = b / a
    dst[di] = Math.round(fgR * fgA + BG_R * invA)
    dst[di + 1] = Math.round(fgG * fgA + BG_G * invA)
    dst[di + 2] = Math.round(fgB * fgA + BG_B * invA)
    dst[di + 3] = 255
  }
}

/** 精确像素盒覆盖可分离重采样：保持像素内部锐利，仅在跨边界 1px 处轻微抗锯齿并完整保留缩小细线。 */
export function blitSharpPixelArt(opts: {
  readonly src: Uint8Array
  readonly srcSize: readonly [number, number]
  readonly dst: Uint8ClampedArray
  readonly dstSize: readonly [number, number]
}): void {
  const [sw, sh] = opts.srcSize
  const [dw, dh] = opts.dstSize
  const xTaps = buildAxisTaps(sw, dw)
  const yTaps = buildAxisTaps(sh, dh)
  const mid = ensureScratch(sh * dw * 4)
  for (let sy = 0; sy < sh; sy += 1) {
    sampleHorizontalRow({
      src: opts.src,
      rowOffset: sy * sw,
      taps: xTaps,
      out: mid,
      outOffset: sy * dw
    })
  }
  for (let dy = 0; dy < dh; dy += 1) {
    const ty = yTaps[dy]
    if (ty) writeVerticalRow({ mid, dw, ty, dst: opts.dst, dstRowOffset: dy * dw })
  }
  if (scratchRowBuf.length > MAX_RETAINED_SCRATCH_FLOATS) releaseResampleScratch()
}

function sampleGlyphBoxAlpha(
  alpha: Uint8Array,
  stride: number,
  box: { readonly ox: number; readonly oy: number; readonly tx: AxisTap; readonly ty: AxisTap }
): number {
  let sum = 0
  for (let sy = box.ty.start; sy < box.ty.end; sy += 1) {
    const wy = Math.min(sy + 1, box.ty.x1) - Math.max(sy, box.ty.x0)
    const row = (box.oy + sy) * stride + box.ox
    for (let sx = box.tx.start; sx < box.tx.end; sx += 1) {
      const wx = Math.min(sx + 1, box.tx.x1) - Math.max(sx, box.tx.x0)
      sum += (alpha[row + sx] ?? 0) * wx * wy
    }
  }
  return sum * box.tx.invLen * box.ty.invLen
}

/** 字图集单元格的像素对齐锐利重采样：精确盒覆盖与缩小态笔画对比度保持。 */
export function resampleGlyphAlphaMask(opts: {
  readonly alpha: Uint8Array
  readonly stride: number
  readonly srcRect: readonly [number, number, number, number]
  readonly dstSize: readonly [number, number]
  readonly color: RgbaTuple
  readonly out: Uint8ClampedArray
}): void {
  const [ox, oy, sw, sh] = opts.srcRect
  const [dw, dh] = opts.dstSize
  const xTaps = buildAxisTaps(sw, dw)
  const yTaps = buildAxisTaps(sh, dh)
  const downRatio = dh < sh ? dh / sh : 1
  const boost = dh < sh ? Math.min(1.4, 1 + 0.52 * (1 - downRatio)) : 1
  const gamma = dh < sh ? 0.8 : 1
  const [cr, cg, cb, ca] = opts.color
  const colorA = ca / 255
  for (let dy = 0; dy < dh; dy += 1) {
    const ty = yTaps[dy]
    if (!ty) continue
    const rowOut = dy * dw
    for (let dx = 0; dx < dw; dx += 1) {
      const tx = xTaps[dx]
      if (!tx) continue
      const rawA = sampleGlyphBoxAlpha(opts.alpha, opts.stride, { ox, oy, tx, ty })
      const baseNorm = rawA / 255
      const shaped =
        gamma < 1 && rawA >= 48
          ? Math.pow(Math.min(1, baseNorm * boost), gamma)
          : Math.max(0, Math.min(1, baseNorm))
      const di = (rowOut + dx) * 4
      opts.out[di] = cr
      opts.out[di + 1] = cg
      opts.out[di + 2] = cb
      opts.out[di + 3] = Math.round(shaped * 255 * colorA)
    }
  }
}

function sampleRectPixel(
  src: Uint8Array,
  stride: number,
  box: { readonly ox: number; readonly oy: number; readonly tx: AxisTap; readonly ty: AxisTap }
): readonly [number, number, number, number] {
  let r = 0
  let g = 0
  let b = 0
  let a = 0
  for (let sy = box.ty.start; sy < box.ty.end; sy += 1) {
    const wy = Math.min(sy + 1, box.ty.x1) - Math.max(sy, box.ty.x0)
    const row = (box.oy + sy) * stride + box.ox
    for (let sx = box.tx.start; sx < box.tx.end; sx += 1) {
      const w = wy * (Math.min(sx + 1, box.tx.x1) - Math.max(sx, box.tx.x0))
      const si = (row + sx) * 4
      const wa = w * (src[si + 3] ?? 0)
      r += (src[si] ?? 0) * wa
      g += (src[si + 1] ?? 0) * wa
      b += (src[si + 2] ?? 0) * wa
      a += wa
    }
  }
  const inv = box.tx.invLen * box.ty.invLen
  const outA = Math.max(0, Math.min(255, Math.round(a * inv)))
  if (a <= 0 || outA === 0) return [0, 0, 0, 0]
  return [Math.round(r / a), Math.round(g / a), Math.round(b / a), outA]
}

function writeTintedPixel(
  out: Uint8ClampedArray,
  di: number,
  pixel: {
    readonly rgba: readonly [number, number, number, number]
    readonly tint: readonly [number, number, number] | null
  }
): void {
  const [r, g, b, a] = pixel.rgba
  const tint = pixel.tint
  out[di] = tint ? Math.round((r * tint[0]) / 255) : r
  out[di + 1] = tint ? Math.round((g * tint[1]) / 255) : g
  out[di + 2] = tint ? Math.round((b * tint[2]) / 255) : b
  out[di + 3] = a
}

function sampleNearestUpscaledPatch(opts: {
  readonly src: Uint8Array
  readonly stride: number
  readonly srcRect: readonly [number, number, number, number]
  readonly dstSize: readonly [number, number]
  readonly phase: readonly [number, number, number, number]
  readonly flipX: boolean
  readonly flipY: boolean
  readonly activeTint: readonly [number, number, number] | null
  readonly out: Uint8ClampedArray
}): void {
  const [ox, oy, sw, sh] = opts.srcRect
  const [dw, dh] = opts.dstSize
  const [px, py, spanW, spanH] = opts.phase
  for (let dy = 0; dy < dh; dy += 1) {
    const rawY = Math.min(sh - 1, Math.max(0, Math.floor(((dy + 0.5 - py) / spanH) * sh)))
    const sy = opts.flipY ? sh - 1 - rawY : rawY
    const srcRow = (oy + sy) * opts.stride + ox
    const outRow = dy * dw
    for (let dx = 0; dx < dw; dx += 1) {
      const rawX = Math.min(sw - 1, Math.max(0, Math.floor(((dx + 0.5 - px) / spanW) * sw)))
      const sx = opts.flipX ? sw - 1 - rawX : rawX
      const si = (srcRow + sx) * 4
      const rgba: readonly [number, number, number, number] = [
        opts.src[si] ?? 0,
        opts.src[si + 1] ?? 0,
        opts.src[si + 2] ?? 0,
        opts.src[si + 3] ?? 0
      ]
      writeTintedPixel(opts.out, (outRow + dx) * 4, { rgba, tint: opts.activeTint })
    }
  }
}

function resolveActiveTint(rawTint?: RgbaTuple | null): readonly [number, number, number] | null {
  if (!rawTint) return null
  if (rawTint[0] === 255 && rawTint[1] === 255 && rawTint[2] === 255) return null
  return [rawTint[0], rawTint[1], rawTint[2]]
}

function sampleBoxFilteredPatch(opts: {
  readonly src: Uint8Array
  readonly stride: number
  readonly srcRect: readonly [number, number, number, number]
  readonly dstSize: readonly [number, number]
  readonly phase?: readonly [number, number, number, number]
  readonly flipX: boolean
  readonly flipY: boolean
  readonly activeTint: readonly [number, number, number] | null
  readonly out: Uint8ClampedArray
}): void {
  const [ox, oy, sw, sh] = opts.srcRect
  const [dw, dh] = opts.dstSize
  const xTaps = buildAxisTaps(sw, dw, opts.phase ? [opts.phase[0], opts.phase[2]] : undefined)
  const yTaps = buildAxisTaps(sh, dh, opts.phase ? [opts.phase[1], opts.phase[3]] : undefined)
  for (let dy = 0; dy < dh; dy += 1) {
    const ty = yTaps[opts.flipY ? dh - dy - 1 : dy]
    if (!ty) continue
    const rowOut = dy * dw
    for (let dx = 0; dx < dw; dx += 1) {
      const tx = xTaps[opts.flipX ? dw - dx - 1 : dx]
      if (!tx) continue
      const rgba = sampleRectPixel(opts.src, opts.stride, { ox, oy, tx, ty })
      writeTintedPixel(opts.out, (rowOut + dx) * 4, { rgba, tint: opts.activeTint })
    }
  }
}

/** 贴图子区域精确盒覆盖重采样（保透明通道、可选翻转、乘法着色与全局亚像素相位对齐），用于原生高分贴图缩小与着色缓存。 */
export function resamplePatchRgba(opts: {
  readonly src: Uint8Array
  readonly stride: number
  readonly srcRect: readonly [number, number, number, number]
  readonly dstSize: readonly [number, number]
  readonly phase?: readonly [number, number, number, number]
  readonly flipX?: boolean
  readonly flipY?: boolean
  readonly tint?: RgbaTuple | null
  readonly out: Uint8ClampedArray
}): void {
  const [, , sw, sh] = opts.srcRect
  const activeTint = resolveActiveTint(opts.tint)
  const common = {
    src: opts.src,
    stride: opts.stride,
    srcRect: opts.srcRect,
    dstSize: opts.dstSize,
    flipX: Boolean(opts.flipX),
    flipY: Boolean(opts.flipY),
    activeTint,
    out: opts.out
  }
  if (opts.phase && opts.phase[2] >= sw && opts.phase[3] >= sh) {
    sampleNearestUpscaledPatch({ ...common, phase: opts.phase })
    return
  }
  sampleBoxFilteredPatch({ ...common, phase: opts.phase })
}
