/** 视觉设计稿可用资产扫描：异步遍历 ResourcePackStack 枚举 pack://textures/... 与可引用控件 ref。 */
import { readdir, readFile } from 'node:fs/promises'
import { extname, join, relative } from 'node:path'
import { createResourcePackStack, parseJsonc } from '@etrnex-studio/jsonui-engine'
import { ok, type Result } from '@workbench/shared'
import type { EditorDesignAssetsResult } from '../../../../shared/dto/studio-editor'
import { isRealPathInsideDir, resolveRgbaDimensions } from '../assets'
import {
  getCachedDevPackPath,
  getCachedProjectAssets,
  type EditorRuntimeContext,
  type EditorSession
} from '../sessions'

const MAX_SCAN_DEPTH = 12

export const MOCKUP_IMAGE_MIME_BY_EXT: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
}

export async function buildPackStackForSession(ctx: EditorRuntimeContext, session: EditorSession) {
  const [devPackPath, cachedAssets] = await Promise.all([
    getCachedDevPackPath(ctx),
    getCachedProjectAssets(ctx, session.projectId)
  ])
  const projectPackRoots = cachedAssets?.projectPackRoots ?? []
  const stack = createResourcePackStack({
    activePackRoot: session.packRoot,
    projectPackRoots,
    devPackPath
  })
  return { stack, devPackPath, projectPackRoots }
}

interface AssetScanState {
  readonly query: string
  readonly limit: number
  readonly out: Set<string>
}

async function scanTexturesUnder(
  target: { readonly root: string; readonly dir: string; readonly depth?: number },
  state: AssetScanState
): Promise<void> {
  const depth = target.depth ?? 0
  if (state.out.size >= state.limit || depth > MAX_SCAN_DEPTH) return
  let entries
  try {
    entries = await readdir(target.dir, { withFileTypes: true })
  } catch {
    // 贴图目录不存在或不可访问时跳过
    return
  }
  for (const entry of entries) {
    if (state.out.size >= state.limit) return
    const full = join(target.dir, entry.name)
    if (entry.isDirectory()) {
      await scanTexturesUnder({ root: target.root, dir: full, depth: depth + 1 }, state)
    } else if (entry.isFile() && MOCKUP_IMAGE_MIME_BY_EXT[extname(entry.name).toLowerCase()]) {
      const rel = relative(target.root, full)
        .replaceAll('\\', '/')
        .replace(/\.[^.]+$/, '')
      const uri = `pack://${rel}`
      if (!state.query || uri.toLowerCase().includes(state.query)) state.out.add(uri)
    }
  }
}

async function readUiJsonObject(filePath: string): Promise<Record<string, unknown> | null> {
  try {
    const parsed = parseJsonc(await readFile(filePath, 'utf8'))
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    // UI JSON 无法解析时跳过
    return null
  }
}

function refFromKey(ns: string, key: string): string {
  if (key === 'namespace') return ''
  const ctrlName = (key.split('@')[0] ?? '').trim()
  return ctrlName ? `${ns}.${ctrlName}` : ''
}

async function collectRefsFromUiFile(filePath: string, state: AssetScanState): Promise<void> {
  const parsed = await readUiJsonObject(filePath)
  if (!parsed) return
  const rawNs = parsed['namespace']
  if (typeof rawNs !== 'string') return
  const ns = rawNs.trim()
  if (!ns) return
  for (const key of Object.keys(parsed)) {
    if (state.out.size >= state.limit) return
    const ref = refFromKey(ns, key)
    if (ref && (!state.query || ref.toLowerCase().includes(state.query))) state.out.add(ref)
  }
}

async function scanControlRefsInDir(
  uiDir: string,
  state: AssetScanState,
  depth = 0
): Promise<void> {
  if (state.out.size >= state.limit || depth > MAX_SCAN_DEPTH) return
  let entries
  try {
    entries = await readdir(uiDir, { withFileTypes: true })
  } catch {
    // UI 目录不存在或不可访问时跳过
    return
  }
  for (const entry of entries) {
    if (state.out.size >= state.limit) return
    const full = join(uiDir, entry.name)
    if (entry.isDirectory()) {
      await scanControlRefsInDir(full, state, depth + 1)
    } else if (entry.isFile() && entry.name.endsWith('.json') && !entry.name.startsWith('_')) {
      await collectRefsFromUiFile(full, state)
    }
  }
}

export function parseHtmlTagAttrs(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const re = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g
  let m: RegExpExecArray | null
  while ((m = re.exec(attrText)) !== null) {
    const key = m[1]
    if (key) attrs[key.toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? ''
  }
  return attrs
}

export async function isInsideAnyOverlayRoot(
  roots: readonly string[],
  filePath: string
): Promise<boolean> {
  for (const root of roots) {
    if (await isRealPathInsideDir(root, filePath)) return true
  }
  return false
}

export function cropRgbaRect(
  rgba: Uint8Array,
  frame: { readonly width: number; readonly height: number; readonly scale: number },
  rect: readonly [number, number, number, number]
): { readonly rgba: Uint8Array; readonly width: number; readonly height: number } | null {
  const dims = resolveRgbaDimensions(rgba, frame)
  const x0 = Math.max(0, Math.floor(rect[0] * dims.scale))
  const y0 = Math.max(0, Math.floor(rect[1] * dims.scale))
  const x1 = Math.min(dims.width, Math.ceil((rect[0] + rect[2]) * dims.scale))
  const y1 = Math.min(dims.height, Math.ceil((rect[1] + rect[3]) * dims.scale))
  const w = x1 - x0
  const h = y1 - y0
  if (w <= 0 || h <= 0 || (w === dims.width && h === dims.height)) return null
  const out = new Uint8Array(w * h * 4)
  for (let row = 0; row < h; row++) {
    const srcStart = ((y0 + row) * dims.width + x0) * 4
    out.set(rgba.subarray(srcStart, srcStart + w * 4), row * w * 4)
  }
  return { rgba: out, width: w, height: h }
}

async function scanUiSubdirsOfRoot(root: string, state: AssetScanState): Promise<void> {
  const texDir = join(root, 'textures')
  await scanTexturesUnder({ root, dir: join(texDir, 'ui') }, state)
  if (state.out.size >= state.limit) return
  let entries
  try {
    entries = await readdir(texDir, { withFileTypes: true })
  } catch {
    // 贴图根目录不存在或不可访问时跳过
    return
  }
  for (const entry of entries) {
    if (state.out.size >= state.limit) return
    if (entry.isDirectory() && entry.name.toLowerCase() !== 'ui') {
      await scanTexturesUnder({ root, dir: join(texDir, entry.name, 'ui') }, state)
    }
  }
}

export async function listDesignAssetsOp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  input: {
    readonly query?: string
    readonly kind?: 'all' | 'textures' | 'controls'
    readonly limit?: number
  }
): Promise<Result<EditorDesignAssetsResult>> {
  const { stack } = await buildPackStackForSession(ctx, session)
  const query = (input.query ?? '').trim().toLowerCase()
  const kind = input.kind ?? 'all'
  const limit = Math.max(1, Math.min(120, input.limit ?? 50))
  const textures = new Set<string>()
  const controls = new Set<string>()

  if (kind === 'all' || kind === 'textures') {
    const texState: AssetScanState = { query, limit, out: textures }
    // 按叠层优先级逐包扫描，每包优先枚举 textures/ui 与 textures/*/ui，避免基座包淹没项目自身贴图。
    for (const root of stack.overlayRoots) {
      if (textures.size >= limit) break
      await scanUiSubdirsOfRoot(root, texState)
      if (textures.size < limit) {
        await scanTexturesUnder({ root, dir: join(root, 'textures') }, texState)
      }
    }
  }
  if (kind === 'all' || kind === 'controls') {
    const ctrlState: AssetScanState = { query, limit, out: controls }
    await collectRefsFromUiFile(session.filePath, ctrlState)
    for (const uiDir of stack.uiDirectories(stack.overlayRoots)) {
      await scanControlRefsInDir(uiDir, ctrlState)
    }
  }
  return ok({
    tabId: session.tabId,
    packRoot: session.packRoot,
    textures: [...textures],
    controls: [...controls]
  })
}
