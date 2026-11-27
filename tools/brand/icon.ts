// 生成正式图标（pnpm brand:icon）：SVG 源文件、各尺寸 PNG 与 Windows 多尺寸 ICO。
// 图形在 icon-design.ts，渲染与编码在 raster.ts。
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { blockShapes, SCALE, type Shape } from './icon-design.ts'
import { ico, png, render } from './raster.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 256]

const fmt = (n: number) => String(+n.toFixed(2))

// 同色细描边盖住相邻色块之间的抗锯齿缝
const polygon = ({ points, color }: Shape) =>
  `<polygon points="${points.map((p) => p.map(fmt).join(',')).join(' ')}" fill="${color}" stroke="${color}" stroke-width=".6" stroke-linejoin="round"/>`

function svg(shapes: readonly Shape[]): string {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">',
    '<!-- 由 tools/brand/icon.ts 生成，请勿手改 -->',
    ...shapes.map(polygon),
    '</svg>',
    ''
  ].join('\n')
}

// 应用图标与界面里的标志（标题栏、关于页）用同一套图形，不带底板；24 像素及以下用简化的面板
const full = blockShapes(SCALE, { detail: 'full' })
const small = blockShapes(SCALE, { detail: 'small' })
const pixels = new Map(
  [...ICO_SIZES, 512].map((size) => [size, render(size <= 24 ? small : full, { size })] as const)
)
const pngOf = (size: number) => png(pixels.get(size) ?? Buffer.alloc(0), size)
const windowsIcon = ico(
  ICO_SIZES.map((size) => ({ size, rgba: pixels.get(size) ?? Buffer.alloc(0) }))
)

const outputs: readonly (readonly [string, string | Buffer])[] = [
  ['assets/brand/icon.svg', svg(full)],
  ['assets/brand/icon-512.png', pngOf(512)],
  ['apps/desktop/build/icon.png', pngOf(512)],
  ['apps/desktop/build/icon.ico', windowsIcon],
  ['apps/desktop/resources/icon.png', pngOf(256)],
  ['apps/desktop/resources/icon.ico', windowsIcon],
  ['apps/desktop/src/renderer/src/assets/logo.svg', svg(full)],
  // 标题栏里只有 20 像素，用简化的面板
  ['apps/desktop/src/renderer/src/assets/logo-small.svg', svg(small)],
  ['apps/desktop/src/renderer/public/favicon.png', pngOf(64)]
]

for (const [relative, content] of outputs) {
  const target = resolve(ROOT, relative)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content)
  console.log(`写入 ${relative}`)
}
