/** 渲染进程字体与 Unicode 图集加载器：动态注册 FontFace、按需拉取图集并防卸载竞态泄漏。 */
import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { isOk } from '@workbench/shared'
import type {
  JsonUiSceneLabel,
  StudioFontFaceAsset
} from '../../../../../../../shared/dto/studio-editor'
import { studioEditorApi } from '../../../studio-editor-api'
import { decodeGlyphSheet, type DecodedGlyphSheet, type FontProvider } from './glyph-atlas'
import { clearLabelBitmapCache } from './label-bitmap-cache'
import { collectNeededGlyphPages } from './text-format'

export type { FontProvider } from './glyph-atlas'

const FALLBACK_STACK = '"Microsoft YaHei UI", "Segoe UI", sans-serif'

async function mountFaces(
  faces: readonly StudioFontFaceAsset[],
  target: {
    readonly registered: FontFace[]
    readonly faceByName: Map<string, string>
    readonly isStale: () => boolean
  }
): Promise<void> {
  for (const item of faces) {
    if (target.isStale()) return
    try {
      const copy = new Uint8Array(item.bytes.byteLength)
      copy.set(item.bytes)
      const face = new FontFace(item.cssFamily, copy)
      await face.load()
      if (target.isStale()) return
      document.fonts.add(face)
      target.registered.push(face)
      target.faceByName.set(item.name, item.cssFamily)
    } catch {
      // 忽略损坏或浏览器不支持的字体文件，回退至系统字体
    }
  }
}

async function fetchMissingGlyphs(
  pid: string,
  missing: readonly string[],
  target: {
    readonly glyphSheets: Map<string, DecodedGlyphSheet | null>
    readonly isStale: () => boolean
  }
): Promise<boolean> {
  const res = await studioEditorApi.glyphSheets(pid, missing)
  if (!isOk(res) || target.isStale()) return false
  const loaded = new Set<string>()
  for (const asset of res.value) {
    const decoded = await decodeGlyphSheet(asset)
    if (target.isStale()) {
      if (decoded) {
        decoded.canvas.width = 0
        decoded.canvas.height = 0
      }
      return false
    }
    target.glyphSheets.set(asset.page, decoded)
    loaded.add(asset.page)
  }
  for (const p of missing) {
    if (!loaded.has(p)) target.glyphSheets.set(p, null)
  }
  return loaded.size > 0
}

function createFontProvider(
  faceByName: Map<string, string>,
  glyphSheets: Map<string, DecodedGlyphSheet | null>,
  getAliases: () => Readonly<Record<string, readonly string[]>>
): FontProvider {
  return {
    resolveFontStack: (fontType) => {
      const families = (getAliases()[fontType] ?? [fontType])
        .map((n) => faceByName.get(n))
        .filter((f): f is string => Boolean(f))
        .map((f) => `"${f}"`)
      return families.length > 0 ? `${families.join(', ')}, ${FALLBACK_STACK}` : FALLBACK_STACK
    },
    getGlyphSheet: (page) => glyphSheets.get(page) ?? null
  }
}

function disposeFontState(state: {
  readonly registered: FontFace[]
  readonly faceByName: Map<string, string>
  readonly glyphSheets: Map<string, DecodedGlyphSheet | null>
  readonly inflightPages: Set<string>
}): void {
  for (const face of state.registered) document.fonts.delete(face)
  state.registered.length = 0
  state.faceByName.clear()
  for (const sheet of state.glyphSheets.values()) {
    if (sheet) {
      sheet.canvas.width = 0
      sheet.canvas.height = 0
    }
  }
  state.glyphSheets.clear()
  state.inflightPages.clear()
  clearLabelBitmapCache()
}

export function useProjectFonts(projectId: Ref<string | null>) {
  const fontVersion = ref(0)
  const faceByName = new Map<string, string>()
  const glyphSheets = new Map<string, DecodedGlyphSheet | null>()
  const inflightPages = new Set<string>()
  let aliases: Readonly<Record<string, readonly string[]>> = {}
  const registered: FontFace[] = []
  let loadEpoch = 0
  let disposed = false
  const isStale = (epoch: number): boolean => disposed || epoch !== loadEpoch

  function clearAll(): void {
    loadEpoch += 1
    disposeFontState({ registered, faceByName, glyphSheets, inflightPages })
    aliases = {}
  }

  async function loadForProject(pid: string | null): Promise<void> {
    clearAll()
    const epoch = loadEpoch
    if (!pid) return void (fontVersion.value += 1)
    const res = await studioEditorApi.projectFonts(pid)
    if (!isOk(res) || isStale(epoch)) return
    aliases = res.value.aliases
    await mountFaces(res.value.faces, { registered, faceByName, isStale: () => isStale(epoch) })
    if (!isStale(epoch)) fontVersion.value += 1
  }

  async function ensureGlyphPagesForLabels(labels: readonly JsonUiSceneLabel[]): Promise<void> {
    const pid = projectId.value
    if (!pid || labels.length === 0 || disposed) return
    const missing = collectNeededGlyphPages(labels).filter(
      (p) => !glyphSheets.has(p) && !inflightPages.has(p)
    )
    if (missing.length === 0) return
    const epoch = loadEpoch
    for (const p of missing) inflightPages.add(p)
    try {
      const ok = await fetchMissingGlyphs(pid, missing, {
        glyphSheets,
        isStale: () => isStale(epoch)
      })
      if (ok && !isStale(epoch)) fontVersion.value += 1
    } finally {
      if (epoch === loadEpoch) {
        for (const p of missing) inflightPages.delete(p)
      }
    }
  }

  watch(projectId, (pid) => void loadForProject(pid), { immediate: true })
  onBeforeUnmount(() => {
    disposed = true
    clearAll()
  })

  return {
    fontVersion,
    provider: createFontProvider(faceByName, glyphSheets, () => aliases),
    ensureGlyphPagesForLabels
  }
}
