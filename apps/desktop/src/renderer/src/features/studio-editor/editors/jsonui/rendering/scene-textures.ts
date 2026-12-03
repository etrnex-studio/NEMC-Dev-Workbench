/** 渲染进程原始分辨率贴图缓存与像素对齐直出绘制器：实例级缓存隔离、项目切换代次防污染与画布显存回收。 */
import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { isOk } from '@workbench/shared'
import type {
  JsonUiSceneDrawOp,
  StudioTextureAsset
} from '../../../../../../../shared/dto/studio-editor'
import { studioEditorApi } from '../../../studio-editor-api'
import { resamplePatchRgba } from './pixel-resample'
import type { RgbaTuple } from './text-format'

export interface DecodedTexture {
  readonly id: number
  readonly canvas: HTMLCanvasElement
  readonly width: number
  readonly height: number
  readonly rgba: Uint8Array
}

export interface TextureProvider {
  readonly getTexture: (texture: string) => DecodedTexture | null
  readonly hasAll: (ops: readonly JsonUiSceneDrawOp[]) => boolean
  readonly getPatch?: (key: string) => HTMLCanvasElement | null
  readonly storePatch?: (key: string, canvas: HTMLCanvasElement) => void
}

let nextTexId = 1
const MAX_PATCH_CACHE = 384

function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0
  canvas.height = 0
}

function createInstancePatchCache() {
  const map = new Map<string, HTMLCanvasElement>()
  return {
    get(key: string): HTMLCanvasElement | null {
      const hit = map.get(key)
      if (!hit) return null
      map.delete(key)
      map.set(key, hit)
      return hit
    },
    store(key: string, canvas: HTMLCanvasElement): void {
      map.set(key, canvas)
      while (map.size > MAX_PATCH_CACHE) {
        const oldest = map.keys().next().value
        if (oldest === undefined) break
        const evicted = map.get(oldest)
        if (evicted) releaseCanvas(evicted)
        map.delete(oldest)
      }
    },
    clear(): void {
      for (const c of map.values()) releaseCanvas(c)
      map.clear()
    }
  }
}

async function decodeTextureAsset(asset: StudioTextureAsset): Promise<DecodedTexture | null> {
  try {
    const copy = new Uint8Array(asset.bytes.byteLength)
    copy.set(asset.bytes)
    const bitmap = await createImageBitmap(new Blob([copy], { type: 'image/png' }))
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
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const rgba = new Uint8Array(img.data.buffer, img.data.byteOffset, img.data.byteLength)
    return { id: nextTexId++, canvas, width: canvas.width, height: canvas.height, rgba }
  } catch {
    return null
  }
}

function collectDrawOpTextures(ops: readonly JsonUiSceneDrawOp[]): string[] {
  const set = new Set<string>()
  for (const op of ops) {
    if (op.kind === 'image') set.add(op.texture)
  }
  return [...set]
}

async function fetchTextureChunk(
  pid: string,
  chunk: readonly string[],
  target: {
    readonly decoded: Map<string, DecodedTexture | null>
    readonly isStale: () => boolean
  }
): Promise<boolean> {
  const res = await studioEditorApi.projectTextures(pid, chunk)
  if (!isOk(res) || target.isStale()) return false
  const found = new Set<string>()
  for (const asset of res.value) {
    const tex = await decodeTextureAsset(asset)
    if (target.isStale()) {
      if (tex) releaseCanvas(tex.canvas)
      return false
    }
    target.decoded.set(asset.texture, tex)
    found.add(asset.texture)
  }
  for (const name of chunk) {
    if (!found.has(name)) target.decoded.set(name, null)
  }
  return found.size > 0
}

export function useProjectTextures(projectId: Ref<string | null>) {
  const textureVersion = ref(0)
  const decoded = new Map<string, DecodedTexture | null>()
  const inflight = new Set<string>()
  const patches = createInstancePatchCache()
  let projectEpoch = 0

  function clearAll(): void {
    projectEpoch += 1
    for (const tex of decoded.values()) {
      if (tex) releaseCanvas(tex.canvas)
    }
    decoded.clear()
    inflight.clear()
    patches.clear()
  }

  async function ensureTexturesForDrawOps(ops: readonly JsonUiSceneDrawOp[]): Promise<void> {
    const pid = projectId.value
    if (!pid || ops.length === 0) return
    const missing = collectDrawOpTextures(ops).filter(
      (name) => !decoded.has(name) && !inflight.has(name)
    )
    if (missing.length === 0) return
    const epoch = projectEpoch
    for (const name of missing) inflight.add(name)
    let loadedAny = false
    try {
      for (let i = 0; i < missing.length; i += 64) {
        if (epoch !== projectEpoch) return
        const chunkLoaded = await fetchTextureChunk(pid, missing.slice(i, i + 64), {
          decoded,
          isStale: () => epoch !== projectEpoch
        })
        if (chunkLoaded) loadedAny = true
      }
      if (loadedAny && epoch === projectEpoch) textureVersion.value += 1
    } finally {
      if (epoch === projectEpoch) {
        for (const name of missing) inflight.delete(name)
      }
    }
  }

  watch(projectId, () => {
    clearAll()
    textureVersion.value += 1
  })
  onBeforeUnmount(() => clearAll())

  const provider: TextureProvider = {
    getTexture: (texture) => decoded.get(texture) ?? null,
    hasAll: (ops) => {
      for (const op of ops) {
        if (op.kind === 'image' && !decoded.has(op.texture)) return false
      }
      return true
    },
    getPatch: (key) => patches.get(key),
    storePatch: (key, canvas) => patches.store(key, canvas)
  }

  return { textureVersion, provider, ensureTexturesForDrawOps }
}

function hasActiveTint(tint: RgbaTuple | null): boolean {
  return Boolean(tint && (tint[0] !== 255 || tint[1] !== 255 || tint[2] !== 255))
}

function buildCachedPatch(
  tex: DecodedTexture,
  spec: {
    readonly src: readonly [number, number, number, number]
    readonly dw: number
    readonly dh: number
    readonly flipX: boolean
    readonly flipY: boolean
    readonly tint: RgbaTuple | null
    readonly cache?: Pick<TextureProvider, 'getPatch' | 'storePatch'>
  }
): HTMLCanvasElement | null {
  const [sx, sy, sw, sh] = spec.src
  const tintKey = spec.tint ? `${spec.tint[0]},${spec.tint[1]},${spec.tint[2]}` : 'w'
  const key = `${tex.id}|${sx},${sy},${sw},${sh}|${spec.dw}x${spec.dh}|${spec.flipX ? 1 : 0}${spec.flipY ? 1 : 0}|${tintKey}`
  const hit = spec.cache?.getPatch?.(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = spec.dw
  c.height = spec.dh
  const pctx = c.getContext('2d')
  if (!pctx) return null
  const img = pctx.createImageData(spec.dw, spec.dh)
  resamplePatchRgba({
    src: tex.rgba,
    stride: tex.width,
    srcRect: spec.src,
    dstSize: [spec.dw, spec.dh],
    flipX: spec.flipX,
    flipY: spec.flipY,
    tint: spec.tint,
    out: img.data
  })
  pctx.putImageData(img, 0, 0)
  spec.cache?.storePatch?.(key, c)
  return c
}

function canDirectBlit(
  dw: number,
  dh: number,
  spec: {
    readonly sw: number
    readonly sh: number
    readonly tint: RgbaTuple | null
    readonly flipX: boolean
    readonly flipY: boolean
  }
): boolean {
  return dw >= spec.sw && dh >= spec.sh && !hasActiveTint(spec.tint) && !spec.flipX && !spec.flipY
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
  const x0 = Math.round(spec.dst[0] * spec.pixelScale)
  const y0 = Math.round(spec.dst[1] * spec.pixelScale)
  const x1 = Math.round((spec.dst[0] + spec.dst[2]) * spec.pixelScale)
  const y1 = Math.round((spec.dst[1] + spec.dst[3]) * spec.pixelScale)
  const dw = x1 - x0
  const dh = y1 - y0
  const [sx, sy, sw, sh] = spec.src
  if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return
  const tintAlpha = spec.tint ? spec.tint[3] / 255 : 1
  const prevAlpha = ctx.globalAlpha
  ctx.globalAlpha = Math.max(0, Math.min(1, spec.alpha * tintAlpha))
  ctx.imageSmoothingEnabled = false
  if (canDirectBlit(dw, dh, { sw, sh, tint: spec.tint, flipX: spec.flipX, flipY: spec.flipY })) {
    ctx.drawImage(tex.canvas, sx, sy, sw, sh, x0, y0, dw, dh)
  } else {
    const patch = buildCachedPatch(tex, {
      src: spec.src,
      dw,
      dh,
      flipX: spec.flipX,
      flipY: spec.flipY,
      tint: hasActiveTint(spec.tint) ? spec.tint : null,
      cache: spec.cache
    })
    if (patch) ctx.drawImage(patch, x0, y0)
  }
  ctx.globalAlpha = prevAlpha
}
