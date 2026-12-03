/** 视觉设计稿 <mc-control> 离线渲染与裁剪合成：支持 ref 模板渲染与 nodePath 全屏视口精准裁剪+文字层还原。 */
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import type {
  EditorDesignMockupControlRef,
  EditorDesignMockupWarning,
  JsonUiSceneLabel
} from '../../../../shared/dto/studio-editor'
import { encodeRgbaToPngAsync, encodeSceneRgbaToPngAsync } from '../assets'
import type { EditorRuntimeContext, EditorSession } from '../sessions'
import { cropRgbaRect, parseHtmlTagAttrs } from './mockup.assets'
import { escapeAttr } from './mockup.sanitize'

const MAX_CONTROLS = 24
const MAX_CACHE_ENTRIES = 64

type RenderedScenePayload = Awaited<
  ReturnType<EditorRuntimeContext['deps']['worker']['renderScene']>
>

interface RenderedControlSnippet {
  readonly dataUrl: string
  readonly labelsHtml: string
}

export interface ReplaceControlsEnv {
  readonly ctx: EditorRuntimeContext
  readonly session: EditorSession
  readonly mockupWidth: number
  readonly mockupHeight: number
  readonly projectPackRoots: readonly string[]
  readonly devPackPath: string | null
  readonly nodeSceneCache: Map<string, RenderedScenePayload>
  readonly controls: EditorDesignMockupControlRef[]
  readonly warnings: EditorDesignMockupWarning[]
}

function cacheSet(cache: Map<string, string>, key: string, dataUrl: string): void {
  if (cache.has(key)) cache.delete(key)
  cache.set(key, dataUrl)
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
}

function hashText(text: string): string {
  return createHash('sha1').update(text).digest('hex').slice(0, 10)
}

function clampDim(raw: string | undefined, fallback: number): number {
  const n = Number(raw)
  if (!Number.isFinite(n)) return fallback
  return Math.max(16, Math.min(1024, Math.round(n)))
}

/** 将 SceneLabelDraw 的 0..255 RGBA 颜色数组格式化为 CSS rgba()。 */
export function formatLabelColor(color: readonly [number, number, number, number]): string {
  const r = Math.round(Math.max(0, Math.min(255, color[0])))
  const g = Math.round(Math.max(0, Math.min(255, color[1])))
  const b = Math.round(Math.max(0, Math.min(255, color[2])))
  const a = Math.max(0, Math.min(1, color[3] / 255))
  return `rgba(${r},${g},${b},${a.toFixed(2)})`
}

function renderLabelOverlays(
  labels: readonly JsonUiSceneLabel[],
  origin: readonly [number, number, number, number],
  target: { readonly width: number; readonly height: number }
): string {
  if (labels.length === 0 || origin[2] <= 0 || origin[3] <= 0) return ''
  const sx = target.width / origin[2]
  const sy = target.height / origin[3]
  return labels
    .slice(0, 12)
    .map((l) => {
      const left = Math.round((l.x - origin[0]) * sx)
      const top = Math.round((l.y - origin[1]) * sy)
      const w = Math.max(8, Math.round(l.w * sx))
      const fs = Math.max(8, Math.round(9 * l.fontScale * sy))
      const shadow = l.shadow ? 'text-shadow:1px 1px 0 rgba(0,0,0,0.65);' : ''
      const style = `left:${left}px;top:${top}px;width:${w}px;font-size:${fs}px;color:${formatLabelColor(l.color)};text-align:${l.align};${shadow}`
      return `<span class="nw-mc-ctrl-lbl" style="${style}">${escapeAttr(l.text)}</span>`
    })
    .join('')
}

function buildRefRenderOpts(
  env: ReplaceControlsEnv,
  spec: {
    readonly ref: string
    readonly width: number
    readonly height: number
    readonly scenario?: string
  }
) {
  return {
    packRoot: env.session.packRoot,
    projectPackRoots: env.projectPackRoots,
    devPackPath: env.devPackPath,
    width: spec.width,
    height: spec.height,
    preset: 'desktop' as const,
    ...(spec.scenario ? { scenario: spec.scenario } : {}),
    sourceText: JSON.stringify({ namespace: '__mockup_ctrl__', [`__preview@${spec.ref}`]: {} }),
    filePath: join(env.session.packRoot, 'ui', '__mockup_ctrl__.json'),
    ref: '__mockup_ctrl__.__preview',
    dirtyDocs: [{ filePath: env.session.filePath, text: env.session.currentText }]
  }
}

async function getFullNodeScene(
  env: ReplaceControlsEnv,
  nodePath: string,
  scenario: string | undefined
): Promise<RenderedScenePayload> {
  const rootSeg = nodePath.split('/').filter(Boolean)[0] ?? ''
  const sceneKey = `${rootSeg}|${scenario ?? ''}`
  const existing = env.nodeSceneCache.get(sceneKey)
  if (existing) return existing
  const vpW = env.session.lastViewport?.width ?? Math.max(480, env.mockupWidth)
  const vpH = env.session.lastViewport?.height ?? Math.max(270, env.mockupHeight)
  const rendered = await env.ctx.deps.worker.renderScene({
    packRoot: env.session.packRoot,
    projectPackRoots: env.projectPackRoots,
    devPackPath: env.devPackPath,
    width: vpW,
    height: vpH,
    preset: 'desktop',
    ...(scenario ? { scenario } : {}),
    sourceText: env.session.currentText,
    filePath: env.session.filePath,
    ...(rootSeg ? { ref: rootSeg } : {})
  })
  env.nodeSceneCache.set(sceneKey, rendered)
  return rendered
}

async function renderNodeControl(
  env: ReplaceControlsEnv,
  spec: {
    readonly nodePath: string
    readonly width: number
    readonly height: number
    readonly scenario?: string
  },
  cacheKey: string
): Promise<RenderedControlSnippet | null> {
  const rendered = await getFullNodeScene(env, spec.nodePath, spec.scenario)
  const node = rendered.nodes.find(
    (n) => n.path === spec.nodePath || n.path.endsWith(spec.nodePath)
  )
  if (!node) return null
  const matchingLabels = rendered.labels.filter(
    (l) => l.nodePath === node.path || l.nodePath.startsWith(`${node.path}/`)
  )
  const labelsHtml = renderLabelOverlays(matchingLabels, node.rect, spec)
  const hit = env.ctx.controlRenderCache.get(cacheKey)
  if (hit) return { dataUrl: hit, labelsHtml }
  const cropped = cropRgbaRect(
    rendered.rgba,
    { width: rendered.width, height: rendered.height, scale: rendered.scale },
    node.rect
  )
  const pngBytes = cropped
    ? await encodeRgbaToPngAsync(cropped.rgba, cropped.width, cropped.height)
    : await encodeSceneRgbaToPngAsync(rendered.rgba, {
        width: rendered.width,
        height: rendered.height,
        scale: rendered.scale
      })
  const dataUrl = `data:image/png;base64,${pngBytes.toString('base64')}`
  cacheSet(env.ctx.controlRenderCache, cacheKey, dataUrl)
  return { dataUrl, labelsHtml }
}

async function renderRefControl(
  env: ReplaceControlsEnv,
  spec: {
    readonly ref: string
    readonly width: number
    readonly height: number
    readonly scenario?: string
  },
  cacheKey: string
): Promise<RenderedControlSnippet | null> {
  const rendered = await env.ctx.deps.worker.renderScene(buildRefRenderOpts(env, spec))
  if (!rendered.nodes[0]?.templateFile) return null
  const labelsHtml = renderLabelOverlays(
    rendered.labels,
    [0, 0, rendered.width, rendered.height],
    spec
  )
  const hit = env.ctx.controlRenderCache.get(cacheKey)
  if (hit) return { dataUrl: hit, labelsHtml }
  const pngBytes = await encodeSceneRgbaToPngAsync(rendered.rgba, {
    width: rendered.width,
    height: rendered.height,
    scale: rendered.scale
  })
  const dataUrl = `data:image/png;base64,${pngBytes.toString('base64')}`
  cacheSet(env.ctx.controlRenderCache, cacheKey, dataUrl)
  return { dataUrl, labelsHtml }
}

function buildControlCacheKey(
  env: ReplaceControlsEnv,
  spec: {
    readonly target: string
    readonly isNode: boolean
    readonly width: number
    readonly height: number
    readonly scenario?: string
  }
): string {
  const vpW = env.session.lastViewport?.width ?? env.mockupWidth
  const vpH = env.session.lastViewport?.height ?? env.mockupHeight
  const vpKey = spec.isNode ? `${vpW}x${vpH}` : `${spec.width}x${spec.height}`
  return `${env.session.packRoot}|${spec.target}|${vpKey}|${spec.width}x${spec.height}|${spec.scenario ?? ''}|${hashText(env.session.currentText)}`
}

async function resolveControlSnippet(
  env: ReplaceControlsEnv,
  spec: {
    readonly ref: string
    readonly nodePath: string
    readonly width: number
    readonly height: number
    readonly scenario?: string
  }
): Promise<RenderedControlSnippet | null> {
  if (!spec.nodePath && !spec.ref) return null
  const cacheKey = buildControlCacheKey(env, {
    target: spec.ref || spec.nodePath,
    isNode: Boolean(spec.nodePath),
    width: spec.width,
    height: spec.height,
    scenario: spec.scenario
  })
  try {
    if (spec.nodePath) return await renderNodeControl(env, spec, cacheKey)
    return await renderRefControl(env, spec, cacheKey)
  } catch {
    // 控件离线渲染失败时按缺失降级展示
    return null
  }
}

function formatRenderedControlHtml(
  rendered: RenderedControlSnippet,
  meta: {
    readonly label: string
    readonly width: number
    readonly height: number
    readonly attrs: Record<string, string>
  }
): string {
  const userClass = meta.attrs['class'] ?? ''
  const userStyle = meta.attrs['style'] ?? ''
  if (rendered.labelsHtml) {
    const wrapStyle = `width:${meta.width}px;height:${meta.height}px;${userStyle ? `${userStyle};` : ''}`
    return `<span class="nw-mc-ctrl-wrap ${escapeAttr(userClass)}" data-mc-ref="${escapeAttr(meta.label)}" style="${escapeAttr(wrapStyle)}"><img src="${rendered.dataUrl}" width="${meta.width}" height="${meta.height}" />${rendered.labelsHtml}</span>`
  }
  const cls = userClass ? `nw-mc-ctrl ${userClass}` : 'nw-mc-ctrl'
  const extraStyle = userStyle ? ` style="${escapeAttr(userStyle)}"` : ''
  return `<img class="${escapeAttr(cls)}" src="${rendered.dataUrl}" width="${meta.width}" height="${meta.height}" data-mc-ref="${escapeAttr(meta.label)}"${extraStyle} />`
}

async function renderSingleControlTag(
  attrs: Record<string, string>,
  env: ReplaceControlsEnv
): Promise<string> {
  const ref = (attrs['ref'] ?? '').trim()
  const nodePath = (attrs['node'] ?? '').trim()
  const label = ref || nodePath || '(empty)'
  const width = clampDim(attrs['width'], 120)
  const height = clampDim(attrs['height'], 32)
  const scenario = attrs['scenario']?.trim() || undefined
  const rendered = await resolveControlSnippet(env, { ref, nodePath, width, height, scenario })
  if (!rendered) {
    env.controls.push({ ref: label, width, height, ok: false })
    env.warnings.push({ code: 'missing_control_ref', detail: label })
    return `<div class="nw-mc-ctrl-missing" data-mc-ref="${escapeAttr(label)}" style="width:${width}px;height:${height}px;">missing: ${escapeAttr(label)}</div>`
  }
  env.controls.push({ ref: label, width, height, ok: true })
  return formatRenderedControlHtml(rendered, { label, width, height, attrs })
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
      const label = (attrs['ref'] ?? attrs['node'] ?? '').trim() || '(empty)'
      const w = clampDim(attrs['width'], 120)
      const h = clampDim(attrs['height'], 32)
      env.warnings.push({ code: 'quota_exceeded', detail: `mc-control limit (${MAX_CONTROLS})` })
      out += `<div class="nw-mc-ctrl-missing" style="width:${w}px;height:${h}px;">quota: ${escapeAttr(label)}</div>`
      continue
    }
    out += await renderSingleControlTag(attrs, env)
  }
  return out + rawHtml.slice(lastIndex)
}
