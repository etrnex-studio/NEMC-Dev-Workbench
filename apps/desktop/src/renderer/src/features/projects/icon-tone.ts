/** 从包图标取主色：缩到 16×16 后对不透明、有一定饱和度的像素取平均；结果按地址缓存。 */
const cache = new Map<string, Promise<string | null>>()
const SIZE = 16

function average(data: Uint8ClampedArray): string | null {
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let i = 0; i < data.length; i += 4) {
    const [pr, pg, pb, pa] = [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!]
    const spread = Math.max(pr, pg, pb) - Math.min(pr, pg, pb)
    // 跳过透明与接近灰色的像素，让主色更接近图标的色调
    if (pa < 128 || spread < 24) continue
    r += pr
    g += pg
    b += pb
    n += 1
  }
  return n ? `rgb(${Math.round(r / n)} ${Math.round(g / n)} ${Math.round(b / n)})` : null
}

function compute(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = SIZE
      canvas.height = SIZE
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return resolve(null)
      ctx.drawImage(img, 0, 0, SIZE, SIZE)
      resolve(average(ctx.getImageData(0, 0, SIZE, SIZE).data))
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}

export function iconTone(url: string): Promise<string | null> {
  if (!url) return Promise.resolve(null)
  const hit = cache.get(url)
  if (hit) return hit
  const next = compute(url)
  cache.set(url, next)
  return next
}
