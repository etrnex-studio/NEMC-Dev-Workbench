/** 视觉设计稿 <mc-control> 离线渲染与裁剪合成：支持 node 孤立透明渲染、ref 模板渲染与 texture 九宫格渲染。 */
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import type { ResourcePackStack } from '@etrnex-studio/jsonui-engine'
import type {
  EditorDesignMockupControlRef,
  EditorDesignMockupWarning,
  JsonUiSceneLabel
} from '../../../../shared/dto/studio-editor'
import { encodeRgbaToPngAsync, encodeSceneRgbaToPngAsync } from '../assets'
import {
  collectDirtyDocs,
  computeVisualBounds,
  type EditorRuntimeContext,
  type EditorSession
} from '../sessions'
import { cropRgbaRect, isInsideAnyOverlayRoot, parseHtmlTagAttrs } from './mockup.assets'
import {
  clampDisplayDim,
  formatLabelColor,
  formatRenderedControlHtml,
  formatSpecCacheSuffix,
  isLabelRasterized,
  mergeControlCropRect,
  parseControlTag,
  renderFallbackLabelOverlays,
  resolveDisplaySize,
  type ParsedControlTag
} from './mockup.controls-layout'
import { escapeAttr, validatePackRelativePath } from './mockup.sanitize'

export { formatLabelColor }

const MAX_CONTROLS = 24
const MAX_CACHE_ENTRIES = 64

type RenderedScenePayload = Awaited<
  ReturnType<EditorRuntimeContext['deps']['worker']['renderScene']>
>

interface RenderedControlSnippet {
  readonly dataUrl: string
  readonly labelsHtml: string
  readonly naturalWidth: number
  readonly naturalHeight: number
}

export interface ReplaceControlsEnv {
  readonly ctx: EditorRuntimeContext
  readonly session: EditorSession
  readonly stack: ResourcePackStack
  readonly mockupWidth: number
  readonly mockupHeight: number
  readonly projectPackRoots: readonly string[]
  readonly devPackPath: string | null
  readonly packAssets: Set<string>
  readonly controls: EditorDesignMockupControlRef[]
  readonly warnings: EditorDesignMockupWarning[]
}

function cacheSet(
  cache: EditorRuntimeContext['controlRenderCache'],
  key: string,
  entry: RenderedControlSnippet
): void {
  if (cache.has(key)) cache.delete(key)
  cache.set(key, entry)
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
}

function hashText(text: string): string {
  return createHash('sha1').update(text).digest('hex').slice(0, 10)
}

function hashDirtyDocs(
  docs: readonly { readonly filePath: string; readonly text: string }[]
): string {
  if (docs.length === 0) return ''
  return hashText(docs.map((d) => `${d.filePath}\0${d.text}`).join('\0'))
}

function unrasterizedLabels(
  stack: ResourcePackStack,
  labels: readonly JsonUiSceneLabel[]
): readonly JsonUiSceneLabel[] {
  return labels.filter((l) => !isLabelRasterized(stack, l))
}

function resolveNodeViewport(env: ReplaceControlsEnv): {
  readonly width: number
  readonly height: number
} {
  return {
    width: env.session.lastViewport?.width ?? Math.max(480, env.mockupWidth),
    height: env.session.lastViewport?.height ?? Math.max(270, env.mockupHeight)
  }
}

async function renderIsolatedNodeScene(
  env: ReplaceControlsEnv,
  nodePath: string,
  scenario: string | undefined
): Promise<{ readonly rendered: RenderedScenePayload; readonly resolvedPath: string } | null> {
  const vp = resolveNodeViewport(env)
  const dirtyDocs = collectDirtyDocs(env.ctx, env.session)
  const base = {
    packRoot: env.session.packRoot,
    projectPackRoots: env.projectPackRoots,
    devPackPath: env.devPackPath,
    width: vp.width,
    height: vp.height,
    preset: 'desktop' as const,
    ...(scenario ? { scenario } : {}),
    sourceText: env.session.currentText,
    filePath: env.session.filePath,
    ...(dirtyDocs.length > 0 ? { dirtyDocs } : {})
  }
  const direct = await env.ctx.deps.worker.renderScene({
    ...base,
    isolateNodePath: nodePath,
    includeHeadlessLabels: true
  })
  if (direct.nodes.length > 0) return { rendered: direct, resolvedPath: nodePath }

  // 支持传入省略根段的后缀路径：先跳过光栅快速定位完整路径，再按完整路径孤立渲染。
  const probe = await env.ctx.deps.worker.renderScene({ ...base, skipRaster: true })
  const matched = probe.nodes.find((n) => n.path === nodePath || n.path.endsWith(nodePath))
  if (!matched) return null
  const isolated = await env.ctx.deps.worker.renderScene({
    ...base,
    isolateNodePath: matched.path,
    includeHeadlessLabels: true
  })
  return isolated.nodes.length > 0 ? { rendered: isolated, resolvedPath: matched.path } : null
}

async function encodeCroppedNodePng(
  rendered: RenderedScenePayload,
  cropRect: readonly [number, number, number, number]
): Promise<Buffer | null> {
  const ix0 = Math.max(0, cropRect[0])
  const iy0 = Math.max(0, cropRect[1])
  const ix1 = Math.min(rendered.width, cropRect[0] + cropRect[2])
  const iy1 = Math.min(rendered.height, cropRect[1] + cropRect[3])
  if (ix1 <= ix0 || iy1 <= iy0) return null
  const cropped = cropRgbaRect(
    rendered.rgba,
    { width: rendered.width, height: rendered.height, scale: rendered.scale },
    cropRect
  )
  return cropped
    ? encodeRgbaToPngAsync(cropped.rgba, cropped.width, cropped.height)
    : encodeSceneRgbaToPngAsync(rendered.rgba, {
        width: rendered.width,
        height: rendered.height,
        scale: rendered.scale
      })
}

async function renderNodeControl(
  env: ReplaceControlsEnv,
  spec: ParsedControlTag,
  cacheKey: string
): Promise<RenderedControlSnippet | null> {
  const hit = env.ctx.controlRenderCache.get(cacheKey)
  if (hit) return hit
  const result = await renderIsolatedNodeScene(env, spec.nodePath, spec.scenario)
  if (!result) return null
  const { rendered, resolvedPath } = result
  const node = rendered.nodes.find((n) => n.path === resolvedPath) ?? rendered.nodes[0]
  if (!node) return null
  const visualBounds = computeVisualBounds(rendered.nodes, rendered.drawOps ?? [], rendered.labels)
  const cropRect = mergeControlCropRect(node.rect, visualBounds)
  if (!cropRect) return null
  const pngBytes = await encodeCroppedNodePng(rendered, cropRect)
  if (!pngBytes) return null

  const naturalWidth = Math.max(1, Math.round(cropRect[2]))
  const naturalHeight = Math.max(1, Math.round(cropRect[3]))
  const display = resolveDisplaySize(spec, { width: naturalWidth, height: naturalHeight })
  const fallbackLabels = unrasterizedLabels(env.stack, rendered.labels)
  const labelsHtml = renderFallbackLabelOverlays(fallbackLabels, cropRect, {
    width: display.width,
    height: display.height,
    fit: spec.fit
  })
  const entry: RenderedControlSnippet = {
    dataUrl: `data:image/png;base64,${pngBytes.toString('base64')}`,
    labelsHtml,
    naturalWidth,
    naturalHeight
  }
  cacheSet(env.ctx.controlRenderCache, cacheKey, entry)
  return entry
}

async function renderRefControl(
  env: ReplaceControlsEnv,
  spec: ParsedControlTag,
  cacheKey: string
): Promise<RenderedControlSnippet | null> {
  const hit = env.ctx.controlRenderCache.get(cacheKey)
  if (hit) return hit
  const width = spec.width ?? 120
  const height = spec.height ?? 32
  const dirtyDocs = [
    ...collectDirtyDocs(env.ctx, env.session),
    { filePath: env.session.filePath, text: env.session.currentText }
  ]
  const rendered = await env.ctx.deps.worker.renderScene({
    packRoot: env.session.packRoot,
    projectPackRoots: env.projectPackRoots,
    devPackPath: env.devPackPath,
    width,
    height,
    preset: 'desktop',
    ...(spec.scenario ? { scenario: spec.scenario } : {}),
    includeHeadlessLabels: true,
    sourceText: JSON.stringify({ namespace: '__mockup_ctrl__', [`__preview@${spec.ref}`]: {} }),
    filePath: join(env.session.packRoot, 'ui', '__mockup_ctrl__.json'),
    ref: '__mockup_ctrl__.__preview',
    dirtyDocs
  })
  if (!rendered.nodes[0]?.templateFile) return null
  const pngBytes = await encodeSceneRgbaToPngAsync(rendered.rgba, {
    width: rendered.width,
    height: rendered.height,
    scale: rendered.scale
  })
  const fallbackLabels = unrasterizedLabels(env.stack, rendered.labels)
  const labelsHtml = renderFallbackLabelOverlays(
    fallbackLabels,
    [0, 0, rendered.width, rendered.height],
    { width, height, fit: spec.fit }
  )
  const entry: RenderedControlSnippet = {
    dataUrl: `data:image/png;base64,${pngBytes.toString('base64')}`,
    labelsHtml,
    naturalWidth: rendered.width,
    naturalHeight: rendered.height
  }
  cacheSet(env.ctx.controlRenderCache, cacheKey, entry)
  return entry
}

async function renderTextureControl(
  env: ReplaceControlsEnv,
  spec: ParsedControlTag,
  cacheKey: string
): Promise<RenderedControlSnippet | null> {
  const raw = spec.texture.replace(/^pack:\/\//i, '')
  const rel = validatePackRelativePath(raw)
  if (!rel) {
    env.warnings.push({ code: 'blocked_external_url', detail: spec.texture })
    return null
  }
  const filePath = env.stack.resolveTextureFile(rel)
  if (!filePath || !(await isInsideAnyOverlayRoot(env.stack.overlayRoots, filePath))) {
    return null
  }
  env.packAssets.add(`pack://${rel}`)
  const hit = env.ctx.controlRenderCache.get(cacheKey)
  if (hit) return hit

  const displayW = spec.width ?? 64
  const displayH = spec.height ?? 32
  const logicalW = clampDisplayDim(displayW / spec.scale)
  const logicalH = clampDisplayDim(displayH / spec.scale)
  const rendered = await env.ctx.deps.worker.renderScene({
    packRoot: env.session.packRoot,
    projectPackRoots: env.projectPackRoots,
    devPackPath: env.devPackPath,
    width: logicalW,
    height: logicalH,
    preset: 'desktop',
    sourceText: JSON.stringify({
      namespace: '__mockup_tex__',
      __preview: {
        type: 'image',
        texture: rel,
        size: [logicalW, logicalH],
        ...(spec.tiled ? { tiled: true } : {}),
        ...(spec.tint ? { color: spec.tint } : {}),
        ...(spec.nineslice !== undefined ? { nineslice_size: spec.nineslice } : {})
      }
    }),
    filePath: join(env.session.packRoot, 'ui', '__mockup_tex__.json'),
    ref: '__mockup_tex__.__preview'
  })
  const pngBytes = await encodeSceneRgbaToPngAsync(rendered.rgba, {
    width: rendered.width,
    height: rendered.height,
    scale: rendered.scale
  })
  const entry: RenderedControlSnippet = {
    dataUrl: `data:image/png;base64,${pngBytes.toString('base64')}`,
    labelsHtml: '',
    naturalWidth: logicalW,
    naturalHeight: logicalH
  }
  cacheSet(env.ctx.controlRenderCache, cacheKey, entry)
  return entry
}

function buildControlCacheKey(env: ReplaceControlsEnv, spec: ParsedControlTag): string {
  const mode = spec.nodePath ? 'node' : spec.ref ? 'ref' : 'tex'
  const target = spec.nodePath || spec.ref || spec.texture
  const vp = resolveNodeViewport(env)
  const vpKey =
    mode === 'node' ? `${vp.width}x${vp.height}` : `${spec.width ?? ''}x${spec.height ?? ''}`
  const dirtyHash = mode === 'tex' ? '' : hashDirtyDocs(collectDirtyDocs(env.ctx, env.session))
  const textHash = mode === 'tex' ? '' : hashText(env.session.currentText)
  return `${env.session.packRoot}|${env.devPackPath ?? ''}|${mode}|${target}|${vpKey}|${formatSpecCacheSuffix(spec)}|${textHash}|${dirtyHash}`
}

async function resolveControlSnippet(
  env: ReplaceControlsEnv,
  spec: ParsedControlTag
): Promise<RenderedControlSnippet | null> {
  if (!spec.nodePath && !spec.ref && !spec.texture) return null
  const cacheKey = buildControlCacheKey(env, spec)
  try {
    if (spec.nodePath) return await renderNodeControl(env, spec, cacheKey)
    if (spec.ref) return await renderRefControl(env, spec, cacheKey)
    return await renderTextureControl(env, spec, cacheKey)
  } catch {
    // 控件离线渲染失败时按缺失降级展示
    return null
  }
}

async function renderSingleControlTag(
  attrs: Record<string, string>,
  env: ReplaceControlsEnv
): Promise<string> {
  const spec = parseControlTag(attrs)
  const label = spec.ref || spec.nodePath || spec.texture || '(empty)'
  const rendered = await resolveControlSnippet(env, spec)
  if (!rendered) {
    const fallbackW = spec.width ?? 120
    const fallbackH = spec.height ?? 32
    env.controls.push({ ref: label, width: fallbackW, height: fallbackH, ok: false })
    env.warnings.push({ code: 'missing_control_ref', detail: label })
    return `<div class="nw-mc-ctrl-missing" data-mc-ref="${escapeAttr(label)}" style="width:${fallbackW}px;height:${fallbackH}px;">missing: ${escapeAttr(label)}</div>`
  }
  const display = resolveDisplaySize(spec, {
    width: rendered.naturalWidth,
    height: rendered.naturalHeight
  })
  env.controls.push({
    ref: label,
    width: display.width,
    height: display.height,
    naturalWidth: rendered.naturalWidth,
    naturalHeight: rendered.naturalHeight,
    ok: true
  })
  return formatRenderedControlHtml(rendered, {
    label,
    width: display.width,
    height: display.height,
    fit: spec.fit,
    attrs
  })
}

export async function replaceMcControls(rawHtml: string, env: ReplaceControlsEnv): Promise<string> {
  const re = /<mc-control\b([^>]*?)(?:\/>|>\s*<\/mc-control\s*>)/gi
  let out = ''
  let lastIndex = 0
  let count = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(rawHtml)) !== null) {
    out += rawHtml.slice(lastIndex, m.index)
    lastIndex = re.lastIndex
    const attrs = parseHtmlTagAttrs(m[1] ?? '')
    if (++count > MAX_CONTROLS) {
      const label = (attrs['ref'] ?? attrs['node'] ?? attrs['texture'] ?? '').trim() || '(empty)'
      const parsed = parseControlTag(attrs)
      const w = parsed.width ?? 120
      const h = parsed.height ?? 32
      env.warnings.push({ code: 'quota_exceeded', detail: `mc-control limit (${MAX_CONTROLS})` })
      out += `<div class="nw-mc-ctrl-missing" style="width:${w}px;height:${h}px;">quota: ${escapeAttr(label)}</div>`
      continue
    }
    out += await renderSingleControlTag(attrs, env)
  }
  return out + rawHtml.slice(lastIndex)
}
