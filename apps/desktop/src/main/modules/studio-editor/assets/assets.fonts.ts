/** 动态字体与 MODPC Unicode 图集扫描：复用 ResourcePackStack 统一读取字体、图集与贴图叠层。 */
import { createHash } from 'node:crypto'
import { readdir, readFile, stat } from 'node:fs/promises'
import { basename, extname, join, resolve } from 'node:path'
import {
  createResourcePackStack,
  parseJsonc,
  type ResourcePackStack
} from '@etrnex-studio/jsonui-engine'
import type {
  StudioFontBundle,
  StudioFontFaceAsset,
  StudioGlyphSheetAsset,
  StudioTextureAsset
} from '../../../../shared/dto/studio-editor'
import type { ProjectEditorTarget } from '../studio-editor.ports'
import { isRealPathInsideDir } from './assets.scan'

const FONT_EXTS = new Set(['.ttf', '.otf'])
const MAX_FONT_BYTES = 24 * 1024 * 1024
const MAX_FONT_FACES = 24
const MAX_GLYPH_SHEET_BYTES = 16 * 1024 * 1024
const MAX_TEXTURE_READ_BYTES = 16 * 1024 * 1024
const PAGE_KEY_RE = /^(default8|ascii_sga|[0-9A-F]{2})$/

const DEVPACK_TTF_ALIASES: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['FZLTH_GBK.TTF', ['smooth', 'SmoothFontLatin', 'FZLTHJW_1']],
  ['FZLTZCH_GBK.TTF', ['FZLTZHJW_2']],
  ['HYLLHJ.ttf', ['HanYiLiLiangHeiJian']],
  ['MinecraftTen.ttf', ['MinecraftTen', 'MinecraftTenOriginal']],
  ['MC_TEN.ttf', ['MC_TEN']],
  ['MC_SEVEN.ttf', ['MinecraftSeven', 'MC_SEVEN']],
  ['MC_FIVE.ttf', ['MinecraftFive', 'MC_FIVE']],
  ['Mojangles.ttf', ['Mojangles']],
  ['MINECRAFT_CHINESE.TTF', ['MINECRAFT_CHINESE']]
]

interface RawFontMeta {
  readonly fonts?: ReadonlyArray<{
    readonly font_format?: string
    readonly font_name?: string
    readonly font_file?: string
  }>
  readonly font_aliases?: ReadonlyArray<{
    readonly alias?: string
    readonly fonts?: ReadonlyArray<string | { readonly font_reference?: string }>
  }>
}

function buildFontStack(
  project: ProjectEditorTarget,
  devPackPath: string | null
): ResourcePackStack {
  const projectPackRoots = [
    ...project.packs.filter((p) => p.kind === 'resource').map((p) => p.path),
    project.dir
  ]
  return createResourcePackStack({ projectPackRoots, devPackPath })
}

function cssFamilyOf(projectId: string, filePath: string): string {
  const hash = createHash('sha256')
    .update(`${projectId}:${resolve(filePath)}`)
    .digest('hex')
    .slice(0, 12)
  return `nw-ui-font-${hash}`
}

function toOwnedBytes(buf: Buffer): Uint8Array {
  if (buf.byteOffset === 0 && buf.byteLength === buf.buffer.byteLength) {
    return new Uint8Array(buf.buffer, 0, buf.byteLength)
  }
  return new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
}

async function readFontFile(
  projectId: string,
  name: string,
  filePath: string
): Promise<StudioFontFaceAsset | null> {
  try {
    const st = await stat(filePath)
    if (!st.isFile() || st.size === 0 || st.size > MAX_FONT_BYTES) return null
    const buf = await readFile(filePath)
    return {
      name,
      cssFamily: cssFamilyOf(projectId, filePath),
      bytes: toOwnedBytes(buf)
    }
  } catch {
    // 字体文件缺失或不可读时跳过
    return null
  }
}

async function readMetadata(root: string): Promise<RawFontMeta | null> {
  const metaPath = join(root, 'font', 'font_metadata.json')
  try {
    const raw = parseJsonc(await readFile(metaPath, 'utf8'))
    return raw && typeof raw === 'object' ? (raw as RawFontMeta) : null
  } catch {
    // 无 font_metadata.json 或格式错误时跳过
    return null
  }
}

function extractAliasFontNames(
  raw: ReadonlyArray<string | { readonly font_reference?: string }>
): string[] {
  const names: string[] = []
  for (const item of raw) {
    if (typeof item === 'string' && item) names.push(item)
    else if (item && typeof item === 'object' && typeof item.font_reference === 'string') {
      names.push(item.font_reference)
    }
  }
  return names
}

function mergeMetadataAliases(
  meta: RawFontMeta | null,
  aliases: Record<string, readonly string[]>,
  knownTtfNames: ReadonlySet<string>
): void {
  for (const item of meta?.font_aliases ?? []) {
    if (!item.alias || !Array.isArray(item.fonts) || item.fonts.length === 0) continue
    const names = extractAliasFontNames(item.fonts).filter(
      (n) => knownTtfNames.has(n) || Boolean(aliases[n]?.length)
    )
    if (names.length > 0) aliases[item.alias] = names
  }
}

interface FontScanTarget {
  readonly faces: Map<string, StudioFontFaceAsset>
  readonly aliases: Record<string, readonly string[]>
  readonly filter: ReadonlySet<string> | null
}

function shouldLoadFace(filter: ReadonlySet<string> | null, name: string): boolean {
  return filter === null || filter.has(name)
}

async function scanLooseFonts(
  projectId: string,
  fontDir: string,
  target: FontScanTarget
): Promise<void> {
  let entries
  try {
    entries = await readdir(fontDir, { withFileTypes: true })
  } catch {
    // 字体目录不存在时直接跳过
    return
  }
  for (const entry of entries) {
    if (!entry.isFile() || target.faces.size >= MAX_FONT_FACES) continue
    const ext = extname(entry.name).toLowerCase()
    if (!FONT_EXTS.has(ext)) continue
    const name = basename(entry.name, ext)
    if (!target.aliases[name]) target.aliases[name] = [name]
    if (target.faces.has(name) || !shouldLoadFace(target.filter, name)) continue
    const asset = await readFontFile(projectId, name, join(fontDir, entry.name))
    if (asset) target.faces.set(name, asset)
  }
}

async function loadMetaFontItem(
  projectId: string,
  root: string,
  spec: {
    readonly item: NonNullable<RawFontMeta['fonts']>[number]
    readonly target: FontScanTarget
    readonly knownTtfNames: Set<string>
  }
): Promise<void> {
  const { item, target, knownTtfNames } = spec
  if (!item.font_name || !item.font_file) return
  if (item.font_format && item.font_format.toLowerCase() === 'bitmap') return
  const full = resolve(root, item.font_file)
  if (!FONT_EXTS.has(extname(full).toLowerCase())) return
  if (!(await isRealPathInsideDir(root, full))) return
  knownTtfNames.add(item.font_name)
  if (!target.aliases[item.font_name]) target.aliases[item.font_name] = [item.font_name]
  if (!shouldLoadFace(target.filter, item.font_name)) return
  const asset = await readFontFile(projectId, item.font_name, full)
  if (asset) target.faces.set(item.font_name, asset)
}

async function collectRootFonts(
  projectId: string,
  root: string,
  target: FontScanTarget
): Promise<void> {
  const meta = await readMetadata(root)
  const knownTtfNames = new Set<string>()
  for (const item of meta?.fonts ?? []) {
    if (target.faces.size >= MAX_FONT_FACES) break
    await loadMetaFontItem(projectId, root, { item, target, knownTtfNames })
  }
  mergeMetadataAliases(meta, target.aliases, knownTtfNames)
  await scanLooseFonts(projectId, join(root, 'font'), target)
}

async function loadDevpackBuiltinFonts(
  projectId: string,
  fontsDir: string | null,
  target: FontScanTarget
): Promise<void> {
  if (!fontsDir) return
  for (const [fileName, aliasNames] of DEVPACK_TTF_ALIASES) {
    if (target.faces.size >= MAX_FONT_FACES) break
    const primary = aliasNames[0]
    if (!primary) continue
    for (const alias of aliasNames) {
      if (!target.aliases[alias]) target.aliases[alias] = [primary]
    }
    if (!shouldLoadFace(target.filter, primary)) continue
    const asset = await readFontFile(projectId, primary, join(fontsDir, fileName))
    if (asset) target.faces.set(primary, asset)
  }
}

export async function scanProjectFonts(
  project: ProjectEditorTarget,
  devPackPath: string | null,
  names?: readonly string[]
): Promise<StudioFontBundle> {
  const stack = buildFontStack(project, devPackPath)
  const target: FontScanTarget = {
    faces: new Map<string, StudioFontFaceAsset>(),
    aliases: {},
    filter: names ? new Set(names) : null
  }
  await loadDevpackBuiltinFonts(project.id, stack.builtinFontsDir, target)
  for (const root of stack.fontPackRoots()) {
    await collectRootFonts(project.id, root, target)
  }
  return { faces: [...target.faces.values()], aliases: target.aliases }
}

async function isInsideAnyRoot(roots: readonly string[], file: string): Promise<boolean> {
  for (const root of roots) {
    if (await isRealPathInsideDir(root, file)) return true
  }
  return false
}

/** 通过统一 ResourcePackStack 按高到低覆盖优先级读取 Unicode 图集 PNG。 */
export async function readGlyphSheets(
  project: ProjectEditorTarget,
  devPackPath: string | null,
  pages: readonly string[]
): Promise<StudioGlyphSheetAsset[]> {
  const stack = buildFontStack(project, devPackPath)
  const out: StudioGlyphSheetAsset[] = []
  for (const rawPage of pages) {
    const page = rawPage === 'default8' || rawPage === 'ascii_sga' ? rawPage : rawPage.toUpperCase()
    if (!PAGE_KEY_RE.test(page)) continue
    const file = stack.resolveGlyphSheetFile(page)
    if (!file) continue
    try {
      const st = await stat(file)
      if (!st.isFile() || st.size === 0 || st.size > MAX_GLYPH_SHEET_BYTES) continue
      const buf = await readFile(file)
      out.push({ page, bytes: toOwnedBytes(buf) })
    } catch {
      // 单页图集读取失败时跳过
      continue
    }
  }
  return out
}

/** 按 ResourcePackStack 叠层优先级批量读取原始分辨率贴图 PNG，供画布原生直出渲染。 */
export async function readProjectTextures(
  project: ProjectEditorTarget,
  devPackPath: string | null,
  textures: readonly string[]
): Promise<StudioTextureAsset[]> {
  const stack = buildFontStack(project, devPackPath)
  const out: StudioTextureAsset[] = []
  const seen = new Set<string>()
  for (const rawTex of textures) {
    if (!rawTex || seen.has(rawTex)) continue
    seen.add(rawTex)
    const file = stack.resolveTextureFile(rawTex)
    if (!file || !(await isInsideAnyRoot(stack.overlayRoots, file))) continue
    try {
      const st = await stat(file)
      if (!st.isFile() || st.size === 0 || st.size > MAX_TEXTURE_READ_BYTES) continue
      const buf = await readFile(file)
      out.push({
        texture: rawTex,
        bytes: toOwnedBytes(buf)
      })
    } catch {
      // 单张贴图读取失败时跳过
      continue
    }
  }
  return out
}
