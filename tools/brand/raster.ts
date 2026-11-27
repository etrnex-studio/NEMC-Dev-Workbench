// 图标光栅化与编码：多边形按采样点着色（超采样抗锯齿），输出 PNG 与多尺寸 ICO。
// 只依赖 Node 内置模块，同样的输入总是得到同样的文件。
import { crc32, deflateSync } from 'node:zlib'
import type { Point, Shape } from './icon-design.ts'

const DESIGN = 256

type Rgb = readonly [number, number, number]

/** 采样画布：每个输出像素 ss×ss 个采样点，每点 RGBA（A 只有 0 与 255）。 */
interface Canvas {
  readonly size: number
  readonly ss: number
  readonly width: number
  readonly data: Uint8ClampedArray
}

function rgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}

function canvasOf(size: number): Canvas {
  const ss = size <= 64 ? 8 : 4
  const width = size * ss
  return { size, ss, width, data: new Uint8ClampedArray(width * width * 4) }
}

function put(canvas: Canvas, index: number, [r, g, b]: Rgb): void {
  canvas.data.set([r, g, b, 255], index * 4)
}

// 凸多边形内部（含边上）：各边叉积同号
function inside(points: readonly Point[], x: number, y: number): boolean {
  let sign = 0
  for (const [n, [ax, ay]] of points.entries()) {
    const [bx, by] = points[(n + 1) % points.length] ?? [ax, ay]
    const cross = Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax))
    if (cross === 0) continue
    if (sign === 0) sign = cross
    else if (cross !== sign) return false
  }
  return true
}

function paintShape(canvas: Canvas, shape: Shape): void {
  const k = canvas.width / DESIGN
  const points = shape.points.map(([x, y]): Point => [x * k, y * k])
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  const last = canvas.width - 1
  const [i0, i1] = [
    Math.max(0, Math.floor(Math.min(...xs))),
    Math.min(last, Math.ceil(Math.max(...xs)))
  ]
  const [j0, j1] = [
    Math.max(0, Math.floor(Math.min(...ys))),
    Math.min(last, Math.ceil(Math.max(...ys)))
  ]
  const color = rgb(shape.color)
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      if (inside(points, i + 0.5, j + 0.5)) put(canvas, j * canvas.width + i, color)
    }
  }
}

// 一个输出像素：平均其中的采样点，颜色按不透明度加权
function average(canvas: Canvas, x: number, y: number): number[] {
  const { ss, width, data } = canvas
  const sum = [0, 0, 0, 0]
  for (let sy = 0; sy < ss; sy++) {
    for (let sx = 0; sx < ss; sx++) {
      const at = ((y * ss + sy) * width + x * ss + sx) * 4
      const alpha = (data[at + 3] ?? 0) / 255
      sum.forEach(
        (_, c) => (sum[c] = (sum[c] ?? 0) + (c === 3 ? alpha : (data[at + c] ?? 0) * alpha))
      )
    }
  }
  const [r = 0, g = 0, b = 0, a = 0] = sum
  if (a === 0) return [0, 0, 0, 0]
  return [r / a, g / a, b / a, (a / (ss * ss)) * 255].map(Math.round)
}

/** 渲染成 size×size 的 RGBA 像素，行从上到下。 */
export function render(shapes: readonly Shape[], options: { size: number }): Buffer {
  const { size } = options
  const canvas = canvasOf(size)
  for (const shape of shapes) paintShape(canvas, shape)
  const out = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) out.set(average(canvas, x, y), (y * size + x) * 4)
  }
  return out
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body) >>> 0)
  return Buffer.concat([length, body, crc])
}

export function png(rgba: Buffer, size: number): Buffer {
  const stride = size * 4 + 1
  const raw = Buffer.alloc(stride * size)
  // 每行开头一个字节是过滤类型，0 表示不过滤
  for (let y = 0; y < size; y++) rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4)
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.writeUInt8(8, 8)
  header.writeUInt8(6, 9)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

// ICO 里的 BMP 条目：32 位 BGRA、行从下到上，后接全零的 AND 掩码（透明度由 alpha 决定）
function bmpEntry(rgba: Buffer, size: number): Buffer {
  const pixels = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = rgba.readUInt32LE((y * size + x) * 4)
      const bgra = ((v & 0xff00ff00) | ((v & 0xff) << 16) | ((v >>> 16) & 0xff)) >>> 0
      pixels.writeUInt32LE(bgra, ((size - 1 - y) * size + x) * 4)
    }
  }
  const mask = Buffer.alloc(Math.ceil(size / 32) * 4 * size)
  const header = Buffer.alloc(40)
  header.writeUInt32LE(40, 0)
  header.writeInt32LE(size, 4)
  header.writeInt32LE(size * 2, 8)
  header.writeUInt16LE(1, 12)
  header.writeUInt16LE(32, 14)
  header.writeUInt32LE(pixels.length + mask.length, 20)
  return Buffer.concat([header, pixels, mask])
}

/** 多尺寸 ICO：256 用 PNG 条目，更小的尺寸用 BMP 条目（安装包工具对小尺寸 PNG 条目的支持不一）。 */
export function ico(images: readonly { size: number; rgba: Buffer }[]): Buffer {
  const bodies = images.map(({ size, rgba }) =>
    size >= 256 ? png(rgba, size) : bmpEntry(rgba, size)
  )
  const header = Buffer.alloc(6)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = header.length + 16 * images.length
  const entries = bodies.map((body, n) => {
    const size = images[n]?.size ?? 0
    const entry = Buffer.alloc(16)
    entry.writeUInt8(size % 256, 0)
    entry.writeUInt8(size % 256, 1)
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(body.length, 8)
    entry.writeUInt32LE(offset, 12)
    offset += body.length
    return entry
  })
  return Buffer.concat([header, ...entries, ...bodies])
}
