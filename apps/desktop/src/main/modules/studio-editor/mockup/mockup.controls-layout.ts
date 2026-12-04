/** <mc-control> 标签参数解析、裁剪框合并、字库光栅可用性判定与无字库降级文字叠层计算。 */
import type { ResourcePackStack } from '@etrnex-studio/jsonui-engine'
import type { JsonUiSceneLabel } from '../../../../shared/dto/studio-editor'
import { escapeAttr } from './mockup.sanitize'

export type ControlFitMode = 'contain' | 'fill' | 'cover'

export interface ParsedControlTag {
  readonly ref: string
  readonly nodePath: string
  readonly texture: string
  readonly width: number | undefined
  readonly height: number | undefined
  readonly scale: number
  readonly fit: ControlFitMode
  readonly tiled: boolean
  readonly tint: readonly [number, number, number] | undefined
  readonly nineslice: number | readonly [number, number, number, number] | undefined
  readonly scenario: string | undefined
}

const MIN_DISPLAY_DIM = 4
const MAX_DISPLAY_DIM = 1024

function parseOptionalDim(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === '') return undefined
  const n = Number(raw)
  if (!Number.isFinite(n)) return undefined
  return Math.max(MIN_DISPLAY_DIM, Math.min(MAX_DISPLAY_DIM, Math.round(n)))
}

function parseScale(raw: string | undefined): number {
  if (!raw) return 1
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) return 1
  return Math.max(0.25, Math.min(4, n))
}

function parseFit(raw: string | undefined, fallback: ControlFitMode): ControlFitMode {
  const cleaned = raw?.trim().toLowerCase()
  if (cleaned === 'fill' || cleaned === 'cover' || cleaned === 'contain') return cleaned
  return fallback
}

function parseHexTint(raw: string | undefined): readonly [number, number, number] | undefined {
  if (!raw) return undefined
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw.trim())
  const hex = m?.[1]
  if (!hex) return undefined
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex
  return [
    parseInt(full.slice(0, 2), 16) / 255,
    parseInt(full.slice(2, 4), 16) / 255,
    parseInt(full.slice(4, 6), 16) / 255
  ]
}

function parseNineSlice(
  raw: string | undefined
): number | readonly [number, number, number, number] | undefined {
  if (!raw) return undefined
  const nums = raw
    .split(/[,\s]+/)
    .filter(Boolean)
    .map(Number)
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return undefined
  if (nums.length === 1 && nums[0] !== undefined) return Math.round(nums[0])
  if (nums.length === 4) {
    return [
      Math.round(nums[0] ?? 0),
      Math.round(nums[1] ?? 0),
      Math.round(nums[2] ?? 0),
      Math.round(nums[3] ?? 0)
    ]
  }
  return undefined
}

function normalizeNodePath(raw: string): string {
  const clean = raw.trim().replace(/\/+$/, '')
  if (!clean) return ''
  return clean.startsWith('/') ? clean : `/${clean}`
}

export function parseControlTag(attrs: Record<string, string>): ParsedControlTag {
  const ref = (attrs['ref'] ?? '').trim()
  const nodePath = normalizeNodePath(attrs['node'] ?? '')
  const texture = (attrs['texture'] ?? '').trim()
  return {
    ref,
    nodePath,
    texture,
    width: parseOptionalDim(attrs['width']),
    height: parseOptionalDim(attrs['height']),
    scale: parseScale(attrs['scale']),
    fit: parseFit(attrs['fit'], texture ? 'fill' : 'contain'),
    tiled: attrs['tiled'] === 'true' || attrs['tiled'] === '1',
    tint: parseHexTint(attrs['tint']),
    nineslice: parseNineSlice(attrs['nineslice']),
    scenario: attrs['scenario']?.trim() || undefined
  }
}

export function clampDisplayDim(value: number): number {
  if (!Number.isFinite(value)) return MIN_DISPLAY_DIM
  return Math.max(MIN_DISPLAY_DIM, Math.min(MAX_DISPLAY_DIM, Math.round(value)))
}

/** 按显式宽高、单边等比或自然尺寸×倍率推导最终展示宽高。 */
export function resolveDisplaySize(
  spec: Pick<ParsedControlTag, 'width' | 'height' | 'scale'>,
  natural: { readonly width: number; readonly height: number }
): { readonly width: number; readonly height: number } {
  const nw = Math.max(1, natural.width)
  const nh = Math.max(1, natural.height)
  if (spec.width !== undefined && spec.height !== undefined) {
    return { width: spec.width, height: spec.height }
  }
  if (spec.width !== undefined) {
    return { width: spec.width, height: clampDisplayDim((spec.width * nh) / nw) }
  }
  if (spec.height !== undefined) {
    return { width: clampDisplayDim((spec.height * nw) / nh), height: spec.height }
  }
  return {
    width: clampDisplayDim(nw * spec.scale),
    height: clampDisplayDim(nh * spec.scale)
  }
}

/** 合并控件自身矩形与孤立子树视觉包围盒，保留框外挂载文字/装饰且兼容零尺寸容器。 */
export function mergeControlCropRect(
  nodeRect: readonly [number, number, number, number],
  visualBounds: readonly [number, number, number, number] | null
): readonly [number, number, number, number] | null {
  const hasNode = nodeRect[2] > 0 && nodeRect[3] > 0
  const hasVis = Boolean(visualBounds && visualBounds[2] > 0 && visualBounds[3] > 0)
  if (!hasNode && !hasVis) return null
  if (!hasNode) return visualBounds
  if (!hasVis || !visualBounds) return nodeRect
  const x0 = Math.min(nodeRect[0], visualBounds[0])
  const y0 = Math.min(nodeRect[1], visualBounds[1])
  const x1 = Math.max(nodeRect[0] + nodeRect[2], visualBounds[0] + visualBounds[2])
  const y1 = Math.max(nodeRect[1] + nodeRect[3], visualBounds[1] + visualBounds[3])
  return [x0, y0, x1 - x0, y1 - y0]
}

function pageKeyForCodePoint(cp: number, fontType: string): string | null {
  if (cp < 32 || cp > 65535) return null
  if (fontType === 'rune' && cp <= 255) return 'ascii_sga'
  if (fontType === 'default' && cp <= 126) return 'default8'
  return (cp >> 8).toString(16).toUpperCase().padStart(2, '0')
}

/** 判断标签的所有可打印字符在当前资源包叠层中是否均具备离线光栅字库图集。 */
export function isLabelRasterized(stack: ResourcePackStack, label: JsonUiSceneLabel): boolean {
  const fontType = label.resolvedFontType ?? label.fontType
  const plain = label.text.replace(/§./gu, '')
  const checked = new Set<string>()
  let hasPrintable = false
  for (const ch of plain) {
    const cp = ch.codePointAt(0) ?? 0
    if (cp <= 32) continue
    hasPrintable = true
    const page = pageKeyForCodePoint(cp, fontType)
    if (!page) return false
    if (checked.has(page)) continue
    checked.add(page)
    if (!stack.resolveGlyphSheetFile(page)) return false
  }
  return hasPrintable
}

/** 将 SceneLabelDraw 的 0..255 RGBA 颜色数组格式化为 CSS rgba()。 */
export function formatLabelColor(color: readonly [number, number, number, number]): string {
  const r = Math.round(Math.max(0, Math.min(255, color[0])))
  const g = Math.round(Math.max(0, Math.min(255, color[1])))
  const b = Math.round(Math.max(0, Math.min(255, color[2])))
  const a = Math.max(0, Math.min(1, color[3] / 255))
  return `rgba(${r},${g},${b},${a.toFixed(2)})`
}

function computeImageProjection(
  origin: readonly [number, number, number, number],
  target: { readonly width: number; readonly height: number; readonly fit: ControlFitMode }
): { readonly sx: number; readonly sy: number; readonly offX: number; readonly offY: number } {
  if (target.fit === 'fill') {
    return { sx: target.width / origin[2], sy: target.height / origin[3], offX: 0, offY: 0 }
  }
  const s =
    target.fit === 'cover'
      ? Math.max(target.width / origin[2], target.height / origin[3])
      : Math.min(target.width / origin[2], target.height / origin[3])
  return {
    sx: s,
    sy: s,
    offX: (target.width - origin[2] * s) / 2,
    offY: (target.height - origin[3] * s) / 2
  }
}

/** 仅对缺少字库图集而未被引擎光栅的标签输出 HTML 降级文字层，并对齐 object-fit 投影。 */
export function renderFallbackLabelOverlays(
  labels: readonly JsonUiSceneLabel[],
  origin: readonly [number, number, number, number],
  target: { readonly width: number; readonly height: number; readonly fit: ControlFitMode }
): string {
  if (labels.length === 0 || origin[2] <= 0 || origin[3] <= 0) return ''
  const proj = computeImageProjection(origin, target)
  return labels
    .slice(0, 12)
    .map((l) => {
      const left = Math.round(proj.offX + (l.x - origin[0]) * proj.sx)
      const top = Math.round(proj.offY + (l.y - origin[1]) * proj.sy)
      const minW = Math.max(8, Math.round(l.w * proj.sx))
      const fs = Math.max(8, Math.round(8 * l.fontScale * proj.sy))
      const shadow = l.shadow ? 'text-shadow:1px 1px 0 rgba(0,0,0,0.65);' : ''
      const style = `left:${left}px;top:${top}px;min-width:${minW}px;font-size:${fs}px;color:${formatLabelColor(l.color)};text-align:${l.align};${shadow}`
      return `<span class="nw-mc-ctrl-lbl" style="${style}">${escapeAttr(l.text)}</span>`
    })
    .join('')
}

export function formatSpecCacheSuffix(spec: ParsedControlTag): string {
  const ns = Array.isArray(spec.nineslice) ? spec.nineslice.join(',') : String(spec.nineslice ?? '')
  return [
    spec.width ?? '',
    spec.height ?? '',
    spec.scale,
    spec.fit,
    spec.tiled ? '1' : '0',
    spec.tint?.join(',') ?? '',
    ns,
    spec.scenario ?? ''
  ].join(':')
}

function fitClassSuffix(fit: ControlFitMode, prefix: string): string {
  return fit === 'fill' ? ` ${prefix}--fill` : fit === 'cover' ? ` ${prefix}--cover` : ''
}

export function formatRenderedControlHtml(
  rendered: { readonly dataUrl: string; readonly labelsHtml: string },
  meta: {
    readonly label: string
    readonly width: number
    readonly height: number
    readonly fit: ControlFitMode
    readonly attrs: Record<string, string>
  }
): string {
  const userClass = meta.attrs['class'] ?? ''
  const userStyle = meta.attrs['style'] ?? ''
  if (rendered.labelsHtml) {
    const wrapCls = `nw-mc-ctrl-wrap${fitClassSuffix(meta.fit, 'nw-mc-ctrl-wrap')}${userClass ? ` ${userClass}` : ''}`
    const wrapStyle = `width:${meta.width}px;height:${meta.height}px;${userStyle ? `${userStyle};` : ''}`
    return `<span class="${escapeAttr(wrapCls)}" data-mc-ref="${escapeAttr(meta.label)}" style="${escapeAttr(wrapStyle)}"><img src="${rendered.dataUrl}" width="${meta.width}" height="${meta.height}" />${rendered.labelsHtml}</span>`
  }
  const cls = `nw-mc-ctrl${fitClassSuffix(meta.fit, 'nw-mc-ctrl')}${userClass ? ` ${userClass}` : ''}`
  const extraStyle = userStyle ? ` style="${escapeAttr(userStyle)}"` : ''
  return `<img class="${escapeAttr(cls)}" src="${rendered.dataUrl}" width="${meta.width}" height="${meta.height}" data-mc-ref="${escapeAttr(meta.label)}"${extraStyle} />`
}
