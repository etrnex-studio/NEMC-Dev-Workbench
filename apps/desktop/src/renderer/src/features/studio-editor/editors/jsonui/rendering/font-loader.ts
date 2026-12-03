/** 渲染进程字体与 Unicode 图集加载器：动态注册 FontFace、按需拉取图集并防卸载竞态泄漏。 */
import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { isOk } from '@workbench/shared'
import type {
  JsonUiSceneLabel,
  StudioFontFaceAsset
} from '../../../../../../../shared/dto/studio-editor'
import { studioEditorApi } from '../../../studio-editor-api'
import {
  decodeGlyphSheet,
  releaseGlyphTintCanvas,
  type DecodedGlyphSheet,
  type FontProvider
} from './glyph-atlas'
import { clearLabelBitmapCache } from './label-bitmap-cache'
import { collectNeededGlyphPages } from './text-format'

export type { FontProvider } from './glyph-atlas'

const FALLBACK_STACK = '"Microsoft YaHei UI", "Segoe UI", sans-serif'
const MAX_GLYPH_SHEETS = 24

function putBoundedGlyphSheet(
  glyphSheets: Map<string, DecodedGlyphSheet | null>,
  page: string,
  sheet: DecodedGlyphSheet | null
): void {
  const prev = glyphSheets.get(page)
  if (prev) {
    prev.canvas.width = 0
    prev.canvas.height = 0
  }
  glyphSheets.delete(page)
  glyphSheets.set(page, sheet)
  while (glyphSheets.size > MAX_GLYPH_SHEETS) {
    const oldest = glyphSheets.keys().next().value
    if (oldest === undefined || oldest === page) break
    const evicted = glyphSheets.get(oldest)
    if (evicted) {
      evicted.canvas.width = 0
      evicted.canvas.height = 0
    }
    glyphSheets.delete(oldest)
  }
}

async function mountFaces(
  faces: readonly StudioFontFaceAsset[],
  target: {
    readonly registered: FontFace[]
    readonly faceByName: Map<string, string>
    readonly isStale: () => boolean
  }
): Promise<boolean> {
  let mounted = false
  for (const item of faces) {
    if (target.isStale() || item.bytes.byteLength === 0) continue
    try {
      const face = new FontFace(item.cssFamily, item.bytes as BufferSource)
      await face.load()
      if (target.isStale()) return mounted
      document.fonts.add(face)
      target.registered.push(face)
      target.faceByName.set(item.name, item.cssFamily)
      mounted = true
    } catch {
      // 忽略损坏或浏览器不支持的字体文件，回退至系统字体
    }
  }
  return mounted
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
    putBoundedGlyphSheet(target.glyphSheets, asset.page, decoded)
    loaded.add(asset.page)
  }
  for (const p of missing) {
    if (!loaded.has(p)) putBoundedGlyphSheet(target.glyphSheets, p, null)
  }
  return loaded.size > 0
}

function collectKnownNames(aliases: Readonly<Record<string, readonly string[]>>): Set<string> {
  const names = new Set<string>()
  for (const list of Object.values(aliases)) {
    for (const n of list) names.add(n)
  }
  return names
}

function collectMissingFontNames(
  labels: readonly JsonUiSceneLabel[],
  state: {
    readonly aliases: Readonly<Record<string, readonly string[]>>
    readonly knownNames: ReadonlySet<string>
    readonly attemptedNames: ReadonlySet<string>
    readonly inflightFonts: ReadonlySet<string>
  }
): string[] {
  const missing = new Set<string>()
  for (const label of labels) {
    const refs = state.aliases[label.fontType] ?? [label.fontType]
    for (const name of refs) {
      if (
        state.knownNames.has(name) &&
        !state.attemptedNames.has(name) &&
        !state.inflightFonts.has(name)
      ) {
        missing.add(name)
      }
    }
  }
  return [...missing]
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
    getGlyphSheet: (page) => {
      const hit = glyphSheets.get(page)
      if (hit === undefined) return null
      glyphSheets.delete(page)
      glyphSheets.set(page, hit)
      return hit
    },
    hasCustomFont: (fontType) => Boolean(getAliases()[fontType]?.length)
  }
}

function disposeFontState(state: {
  readonly registered: FontFace[]
  readonly faceByName: Map<string, string>
  readonly glyphSheets: Map<string, DecodedGlyphSheet | null>
  readonly inflightPages: Set<string>
  readonly inflightFonts: Set<string>
  readonly attemptedNames: Set<string>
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
  state.inflightFonts.clear()
  state.attemptedNames.clear()
  releaseGlyphTintCanvas()
  clearLabelBitmapCache()
}

interface FontRuntimeState {
  readonly registered: FontFace[]
  readonly faceByName: Map<string, string>
  readonly glyphSheets: Map<string, DecodedGlyphSheet | null>
  readonly inflightPages: Set<string>
  readonly inflightFonts: Set<string>
  readonly attemptedNames: Set<string>
  aliases: Readonly<Record<string, readonly string[]>>
  knownNames: Set<string>
  pendingLabels: readonly JsonUiSceneLabel[]
  loadEpoch: number
  disposed: boolean
}

function createRuntimeState(): FontRuntimeState {
  return {
    registered: [],
    faceByName: new Map(),
    glyphSheets: new Map(),
    inflightPages: new Set(),
    inflightFonts: new Set(),
    attemptedNames: new Set(),
    aliases: {},
    knownNames: new Set(),
    pendingLabels: [],
    loadEpoch: 0,
    disposed: false
  }
}

function isStaleEpoch(state: FontRuntimeState, epoch: number): boolean {
  return state.disposed || epoch !== state.loadEpoch
}

function resetRuntimeState(state: FontRuntimeState): void {
  state.loadEpoch += 1
  disposeFontState(state)
  state.aliases = {}
  state.knownNames = new Set()
  state.pendingLabels = []
}

async function fetchMissingFontFaces(
  pid: string,
  missing: readonly string[],
  state: FontRuntimeState
): Promise<boolean> {
  const epoch = state.loadEpoch
  for (const name of missing) state.inflightFonts.add(name)
  try {
    const res = await studioEditorApi.projectFonts(pid, missing)
    if (!isOk(res) || isStaleEpoch(state, epoch)) return false
    for (const name of missing) state.attemptedNames.add(name)
    const mounted = await mountFaces(res.value.faces, {
      registered: state.registered,
      faceByName: state.faceByName,
      isStale: () => isStaleEpoch(state, epoch)
    })
    return mounted && !isStaleEpoch(state, epoch)
  } finally {
    if (epoch === state.loadEpoch) {
      for (const name of missing) state.inflightFonts.delete(name)
    }
  }
}

async function ensureMissingGlyphPages(
  pid: string,
  missing: readonly string[],
  state: FontRuntimeState
): Promise<boolean> {
  const epoch = state.loadEpoch
  for (const p of missing) state.inflightPages.add(p)
  try {
    const ok = await fetchMissingGlyphs(pid, missing, {
      glyphSheets: state.glyphSheets,
      isStale: () => isStaleEpoch(state, epoch)
    })
    return ok && !isStaleEpoch(state, epoch)
  } finally {
    if (epoch === state.loadEpoch) {
      for (const p of missing) state.inflightPages.delete(p)
    }
  }
}

export function useProjectFonts(projectId: Ref<string | null>) {
  const fontVersion = ref(0)
  const state = createRuntimeState()

  async function ensureFaces(pid: string, labels: readonly JsonUiSceneLabel[]): Promise<void> {
    state.pendingLabels = labels
    const missing = collectMissingFontNames(labels, state)
    if (missing.length > 0 && (await fetchMissingFontFaces(pid, missing, state))) {
      fontVersion.value += 1
    }
  }

  async function loadForProject(pid: string | null): Promise<void> {
    resetRuntimeState(state)
    const epoch = state.loadEpoch
    if (!pid) return void (fontVersion.value += 1)
    const res = await studioEditorApi.projectFonts(pid, [])
    if (!isOk(res) || isStaleEpoch(state, epoch)) return
    state.aliases = res.value.aliases
    state.knownNames = collectKnownNames(state.aliases)
    if (state.pendingLabels.length > 0) void ensureFaces(pid, state.pendingLabels)
  }

  async function ensureGlyphPagesForLabels(labels: readonly JsonUiSceneLabel[]): Promise<void> {
    const pid = projectId.value
    if (!pid || labels.length === 0 || state.disposed) return
    void ensureFaces(pid, labels)
    const hasCustomFont = (ft: string): boolean => Boolean(state.aliases[ft]?.length)
    const missing = collectNeededGlyphPages(labels, hasCustomFont).filter(
      (p) => !state.glyphSheets.has(p) && !state.inflightPages.has(p)
    )
    if (missing.length > 0 && (await ensureMissingGlyphPages(pid, missing, state))) {
      fontVersion.value += 1
    }
  }

  watch(projectId, (pid) => void loadForProject(pid), { immediate: true })
  onBeforeUnmount(() => {
    state.disposed = true
    resetRuntimeState(state)
  })

  return {
    fontVersion,
    provider: createFontProvider(state.faceByName, state.glyphSheets, () => state.aliases),
    ensureGlyphPagesForLabels
  }
}
