/** 视觉设计稿（HTML Mockup）安全编译、ResourcePackStack 贴图内联、<mc-control> 合成与离屏截图。 */
import { randomBytes } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import type { ResourcePackStack } from '@etrnex-studio/jsonui-engine'
import { fail, ok, type Result } from '@workbench/shared'
import type {
  EditorDesignMockup,
  EditorDesignMockupControlRef,
  EditorDesignMockupSummary,
  EditorDesignMockupWarning
} from '../../../../shared/dto/studio-editor'
import { isRealPathInsideDir } from '../assets'
import type { EditorRuntimeContext, EditorSession } from '../sessions'
import {
  buildPackStackForSession,
  isInsideAnyOverlayRoot,
  MOCKUP_IMAGE_MIME_BY_EXT
} from './mockup.assets'
import { replaceMcControls } from './mockup.controls'
import {
  sanitizeMockupCss,
  sanitizeMockupHtml,
  validatePackRelativePath,
  wrapCompiledMockupHtml
} from './mockup.sanitize'

const MAX_SINGLE_IMAGE_BYTES = 2 * 1024 * 1024
const MAX_TOTAL_INLINE_BYTES = 8 * 1024 * 1024

export interface MockupUpsertInput {
  readonly tabId: string
  readonly variantId?: string
  readonly title: string
  readonly width?: number
  readonly height?: number
  readonly html: string
  readonly css?: string
  readonly notes?: string
}

async function findImageInRoot(
  root: string,
  candidates: readonly string[]
): Promise<{ readonly filePath: string; readonly mime: string } | null> {
  for (const rel of candidates) {
    const full = join(root, rel)
    const mime = MOCKUP_IMAGE_MIME_BY_EXT[extname(full).toLowerCase()]
    if (!mime || !(await isRealPathInsideDir(root, full))) continue
    try {
      const st = await stat(full)
      if (st.isFile()) return { filePath: full, mime }
    } catch {
      // 忽略不可访问文件
    }
  }
  return null
}

async function resolveImageInStack(
  stack: ResourcePackStack,
  relPath: string
): Promise<{ readonly filePath: string; readonly mime: string } | null> {
  const png = stack.resolveTextureFile(relPath)
  if (png && (await isInsideAnyOverlayRoot(stack.overlayRoots, png))) {
    return { filePath: png, mime: 'image/png' }
  }
  const hasExt = extname(relPath).toLowerCase()
  const candidates = hasExt
    ? [relPath]
    : ['.png', '.jpg', '.jpeg', '.webp'].map((e) => `${relPath}${e}`)
  for (const root of stack.overlayRoots) {
    const hit = await findImageInRoot(root, candidates)
    if (hit) return hit
  }
  return null
}

function createPackResolver(
  stack: ResourcePackStack,
  state: {
    readonly packAssets: Set<string>
    readonly warnings: EditorDesignMockupWarning[]
    totalBytes: number
  }
) {
  return async (rawPackPath: string): Promise<string | null> => {
    const rel = validatePackRelativePath(rawPackPath)
    if (!rel) {
      state.warnings.push({ code: 'blocked_external_url', detail: `pack://${rawPackPath}` })
      return null
    }
    const found = await resolveImageInStack(stack, rel)
    if (!found) {
      state.warnings.push({ code: 'missing_pack_asset', detail: `pack://${rel}` })
      return null
    }
    let st
    try {
      st = await stat(found.filePath)
    } catch {
      state.warnings.push({ code: 'missing_pack_asset', detail: `pack://${rel}` })
      return null
    }
    if (
      !st.isFile() ||
      st.size > MAX_SINGLE_IMAGE_BYTES ||
      state.totalBytes + st.size > MAX_TOTAL_INLINE_BYTES
    ) {
      state.warnings.push({ code: 'quota_exceeded', detail: `pack://${rel}` })
      return null
    }
    const buf = await readFile(found.filePath)
    if (
      buf.byteLength > MAX_SINGLE_IMAGE_BYTES ||
      state.totalBytes + buf.byteLength > MAX_TOTAL_INLINE_BYTES
    ) {
      state.warnings.push({ code: 'quota_exceeded', detail: `pack://${rel}` })
      return null
    }
    state.totalBytes += buf.byteLength
    state.packAssets.add(`pack://${rel}`)
    return `data:${found.mime};base64,${buf.toString('base64')}`
  }
}

function emitMockupChanged(
  ctx: EditorRuntimeContext,
  tabId: string,
  latestId: string | null
): void {
  const win = ctx.windows.windowOfTab(tabId)
  if (!win) return
  ctx.deps.windows.send(win.windowId, 'studio-editor:mockup-changed', {
    tabId,
    mockups: ctx.sessions.listMockups(tabId),
    latestId
  })
}

function buildMockupRecord(
  session: EditorSession,
  input: MockupUpsertInput,
  compiled: {
    readonly width: number
    readonly height: number
    readonly compiledHtml: string
    readonly previewPngBase64: string | undefined
    readonly controls: readonly EditorDesignMockupControlRef[]
    readonly packAssets: ReadonlySet<string>
    readonly warnings: readonly EditorDesignMockupWarning[]
  }
): EditorDesignMockup {
  const now = Date.now()
  return {
    id: `mk_${randomBytes(4).toString('hex')}`,
    tabId: session.tabId,
    variantId: input.variantId?.trim() || 'v1',
    title: input.title.trim(),
    width: compiled.width,
    height: compiled.height,
    notes: input.notes?.trim() ?? '',
    controlCount: compiled.controls.length,
    packAssetCount: compiled.packAssets.size,
    warningCount: compiled.warnings.length,
    createdAt: now,
    updatedAt: now,
    compiledHtml: compiled.compiledHtml,
    ...(compiled.previewPngBase64 ? { previewPngBase64: compiled.previewPngBase64 } : {}),
    controls: compiled.controls,
    packAssets: [...compiled.packAssets],
    warnings: compiled.warnings
  }
}

export async function upsertMockupOp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  input: MockupUpsertInput
): Promise<Result<EditorDesignMockup>> {
  const { stack, devPackPath, projectPackRoots } = await buildPackStackForSession(ctx, session)
  const warnings: EditorDesignMockupWarning[] = []
  const controls: EditorDesignMockupControlRef[] = []
  const packAssets = new Set<string>()
  const resolvePack = createPackResolver(stack, { packAssets, warnings, totalBytes: 0 })
  const width = Math.max(120, Math.min(1920, Math.round(input.width ?? 512)))
  const height = Math.max(120, Math.min(1080, Math.round(input.height ?? 288)))
  const withControls = await replaceMcControls(input.html, {
    ctx,
    session,
    stack,
    mockupWidth: width,
    mockupHeight: height,
    projectPackRoots,
    devPackPath,
    packAssets,
    controls,
    warnings
  })
  const cleanCss = input.css ? await sanitizeMockupCss(input.css, resolvePack, warnings) : ''
  const cleanBody = await sanitizeMockupHtml(withControls, resolvePack, warnings)
  const compiledHtml = wrapCompiledMockupHtml({
    title: input.title,
    width,
    height,
    css: cleanCss,
    bodyHtml: cleanBody
  })
  const previewPngBase64 =
    (await ctx.deps
      .captureHtmlPreview?.({ html: compiledHtml, width, height })
      .catch(() => null)) ?? undefined
  const record = buildMockupRecord(session, input, {
    width,
    height,
    compiledHtml,
    previewPngBase64,
    controls,
    packAssets,
    warnings
  })
  const saved = ctx.sessions.upsertMockup(session.tabId, record)
  if (!saved) return fail('invalid', '编辑会话不存在', { code: 'editor_tab_not_found' })
  emitMockupChanged(ctx, session.tabId, saved.id)
  return ok(saved)
}

export function listMockupsOp(
  ctx: EditorRuntimeContext,
  session: EditorSession
): Result<readonly EditorDesignMockupSummary[]> {
  return ok(ctx.sessions.listMockups(session.tabId))
}

export function getMockupOp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  mockupId: string
): Result<EditorDesignMockup> {
  const found = ctx.sessions.getMockup(session.tabId, mockupId)
  return found
    ? ok(found)
    : fail('invalid', `找不到指定的设计稿：${mockupId}`, { code: 'editor_mockup_not_found' })
}

export function deleteMockupOp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  mockupId: string
): Result<{ readonly tabId: string; readonly deleted: boolean }> {
  const deleted = ctx.sessions.deleteMockup(session.tabId, mockupId)
  if (deleted) emitMockupChanged(ctx, session.tabId, null)
  return ok({ tabId: session.tabId, deleted })
}
