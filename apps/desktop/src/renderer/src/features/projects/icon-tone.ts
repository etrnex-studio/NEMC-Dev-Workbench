/** 从包图标取主色：缩到 16×16 后对不透明、有一定饱和度的像素取平均；按短指纹做有界 LRU 缓存。 */
const cache = new Map<string, Promise<string | null>>()
const MAX_CACHE = 64
const SIZE = 16

function fingerprintOf(url: string): string {
  let hash = 2166136261
  const step = Math.max(1, Math.floor(url.length / 256))
  for (let i = 0; i < url.length; i += step) {
    hash ^= url.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `${url.length}:${hash >>> 0}:${url.slice(-24)}`
}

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
  const key = fingerprintOf(url)
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const next = compute(url)
  cache.set(key, next)
  while (cache.size > MAX_CACHE) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
  return next
}
