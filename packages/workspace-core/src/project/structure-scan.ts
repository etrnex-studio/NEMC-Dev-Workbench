import { join, posix } from 'node:path'
import { dirNames, hasEntry } from '../dir-entries'
import {
  classifyManifest,
  packKind,
  type Manifest,
  type ManifestDependency,
  type ManifestPackKind
} from '../manifest/manifest'
import type { PackKind } from '../config/workbench.types'
import type { DirEntry, FileSystemPort } from '../ports'
import { PACK_LIST_FILES } from '../packs/pack-lists'
import { ARCHIVE_NOISE, isIgnoredStructureDir, STRUCTURE_IGNORED_DIRS } from './exclude'

/** 标准基岩版包容器目录名。 */
const PACK_CONTAINERS = new Set([
  'behavior_packs',
  'resource_packs',
  'development_behavior_packs',
  'development_resource_packs'
])

const MAX_PACK_DEPTH = 4
const MAX_SUBDIRS = 200
const MAX_VISITED_DIRS = 1000
const MAX_SHELL_DEPTH = 3
const LEVEL_NAME_MAX = 200

export type StructureDiagnosticSeverity = 'info' | 'warning' | 'error'

export type StructureDiagnosticCode =
  | 'dir_unreadable'
  | 'marker_invalid'
  | 'legacy_root_workbench'
  | 'manifest_unreadable'
  | 'pack_skipped'
  | 'pack_kind_mismatch'
  | 'pack_missing'
  | 'pack_unregistered'
  | 'pack_limit_exceeded'
  | 'mcstudio_config_invalid'
  | 'mcstudio_unsupported'
  | 'no_project_content'

export interface StructureDiagnostic {
  readonly severity: StructureDiagnosticSeverity
  readonly code: StructureDiagnosticCode
  readonly message: string
  readonly path?: string
}

/** 平台按目录名识别包类型所用的文件夹存在状态。 */
export interface PackTypeFolders {
  readonly entities: boolean
  readonly textures: boolean
  readonly shader: boolean
}

export interface BedrockPack {
  /** 相对项目根、使用正斜杠的路径；包就在根目录时为 `.`。 */
  readonly path: string
  readonly kind: PackKind
  readonly manifestPath: string
  readonly manifest: Manifest | null
  readonly name: string
  readonly description: string
  readonly uuid: string
  readonly version: number[]
  readonly minEngineVersion: number[]
  readonly dependencies: readonly ManifestDependency[]
  readonly folders: PackTypeFolders
  /** 是否位于标准世界容器目录（behavior_packs/ 或 resource_packs/）内。 */
  readonly inWorldContainer: boolean
  /** manifest 的 UUID 是否出现在根目录 world_*_packs.json 中；无包列表文件时为 null。 */
  readonly inPackList: boolean | null
}

/** 唯一标准世界目录（固定位于项目根目录 `.`，同时含 level.dat 与 db/）。 */
export interface BedrockWorld {
  readonly levelName: string | null
  readonly hasLevelDatOld: boolean
  readonly hasIcon: boolean
}

const SKIPPED_LABEL: Readonly<Record<Exclude<ManifestPackKind, PackKind>, string>> = {
  world: '世界模板',
  skin: '皮肤包',
  unknown: '无法识别类型的包'
}

export const pathLabel = (path: string): string => (path === '.' ? '根目录' : path)

/** 唯一标准基岩版世界判定：目录同时存在 level.dat 文件与 db/ 目录。 */
export const isStandardWorldEntries = (entries: readonly DirEntry[]): boolean =>
  hasEntry(entries, 'level.dat', 'file') && hasEntry(entries, 'db', 'dir')

export async function hasStandardWorld(dir: string, fs: FileSystemPort): Promise<boolean> {
  const entries = await fs.list(dir)
  return entries !== null && isStandardWorldEntries(entries)
}

const joinRel = (base: string, child: string): string => (base === '.' ? child : `${base}/${child}`)

function absPath(root: string, rel: string): string {
  return rel === '.' ? root : join(root, ...rel.split('/'))
}

export async function readRootWorld(
  dir: string,
  entries: readonly DirEntry[],
  fs: FileSystemPort
): Promise<BedrockWorld | null> {
  if (!isStandardWorldEntries(entries)) return null
  const raw = await fs.readText(join(dir, 'levelname.txt'))
  const line = raw?.split(/\r?\n/)[0]?.trim()
  return {
    levelName: line ? line.slice(0, LEVEL_NAME_MAX) : null,
    hasLevelDatOld: hasEntry(entries, 'level.dat_old', 'file'),
    hasIcon: hasEntry(entries, 'world_icon.jpeg', 'file')
  }
}

/** 读取根目录的 world_*_packs.json 中的 pack_id 集合；文件缺失或不是数组时为 null。 */
export async function readPackListUuids(
  dir: string,
  fs: FileSystemPort
): Promise<Readonly<Record<PackKind, ReadonlySet<string> | null>>> {
  const readOne = async (kind: PackKind): Promise<ReadonlySet<string> | null> => {
    const text = await fs.readText(join(dir, PACK_LIST_FILES[kind]))
    if (text === null || !text.trim()) return null
    try {
      const parsed: unknown = JSON.parse(text.replace(/^\uFEFF/, ''))
      if (!Array.isArray(parsed)) return null
      const ids = new Set<string>()
      for (const item of parsed) {
        if (
          item &&
          typeof item === 'object' &&
          typeof (item as { pack_id?: unknown }).pack_id === 'string'
        ) {
          ids.add((item as { pack_id: string }).pack_id.trim().toLowerCase())
        }
      }
      return ids
    } catch {
      return null
    }
  }
  const [behavior, resource] = await Promise.all([readOne('behavior'), readOne('resource')])
  return { behavior, resource }
}

function isInWorldContainer(path: string): boolean {
  if (path === '.') return false
  const first = path.split('/')[0]?.toLowerCase() ?? ''
  return first === 'behavior_packs' || first === 'resource_packs'
}

function fallbackPackName(headerName: string, path: string): string {
  const trimmed = headerName.trim()
  if (trimmed) return trimmed
  return path === '.' ? '' : posix.basename(path)
}

function foldersOf(entries: readonly DirEntry[] | null): PackTypeFolders {
  if (!entries) return { entities: false, textures: false, shader: false }
  return {
    entities: hasEntry(entries, 'entities', 'dir'),
    textures: hasEntry(entries, 'textures', 'dir'),
    shader: hasEntry(entries, 'shader', 'dir')
  }
}

export type PackProbe =
  | { readonly state: 'pack'; readonly pack: BedrockPack }
  | {
      readonly state: 'skipped'
      readonly kind: Exclude<ManifestPackKind, PackKind>
      readonly note: string
    }
  | { readonly state: 'invalid'; readonly note: string }
  | { readonly state: 'other' }
  | { readonly state: 'missing' }

export async function probePackAt(input: {
  readonly dir: string
  readonly path: string
  readonly entries?: readonly DirEntry[] | null
  readonly packLists: Readonly<Record<PackKind, ReadonlySet<string> | null>>
  readonly fs: FileSystemPort
}): Promise<PackProbe> {
  const manifestPath = input.path === '.' ? 'manifest.json' : `${input.path}/manifest.json`
  const fullDir = absPath(input.dir, input.path)
  const text = await input.fs.readText(join(fullDir, 'manifest.json'))
  if (text === null) return { state: 'missing' }
  const classified = classifyManifest(text)
  if (classified.kind === 'invalid') {
    return { state: 'invalid', note: `${pathLabel(input.path)} 的 manifest.json 无法解析` }
  }
  if (classified.kind === 'other') return { state: 'other' }
  const { manifest } = classified
  const kind = packKind(manifest)
  if (kind === 'behavior' || kind === 'resource') {
    const dirEntries = input.entries === undefined ? await input.fs.list(fullDir) : input.entries
    const { name, description, uuid, version, minEngineVersion } = manifest.header
    const list = input.packLists[kind]
    return {
      state: 'pack',
      pack: {
        path: input.path,
        kind,
        manifestPath,
        manifest,
        name: fallbackPackName(name, input.path),
        description,
        uuid,
        version,
        minEngineVersion,
        dependencies: manifest.dependencies,
        folders: foldersOf(dirEntries),
        inWorldContainer: isInWorldContainer(input.path),
        inPackList: list ? list.has(uuid.toLowerCase()) : null
      }
    }
  }
  return {
    state: 'skipped',
    kind,
    note: `${pathLabel(input.path)} 是${SKIPPED_LABEL[kind]}，已跳过`
  }
}

const isContainerParent = (path: string): boolean => {
  const parent = posix.dirname(path)
  if (parent === '.') return false
  return PACK_CONTAINERS.has(posix.basename(parent).toLowerCase())
}

interface ScanInput {
  readonly dir: string
  readonly entries: readonly DirEntry[]
  readonly hasWorld: boolean
  readonly packLists: Readonly<Record<PackKind, ReadonlySet<string> | null>>
  readonly fs: FileSystemPort
  readonly diagnostics: StructureDiagnostic[]
}

/** 处理目录中的 manifest.json，返回是否应停止向该目录内部继续递归。 */
async function handleManifestAt(
  input: ScanInput,
  packs: BedrockPack[],
  at: { readonly path: string; readonly entries: readonly DirEntry[]; readonly depth: number }
): Promise<boolean> {
  const probe = await probePackAt({
    dir: input.dir,
    path: at.path,
    entries: at.entries,
    packLists: input.packLists,
    fs: input.fs
  })
  if (probe.state === 'pack') {
    packs.push(probe.pack)
    return true
  }
  if (probe.state === 'skipped') {
    const isRootWorldTemplate = input.hasWorld && at.path === '.' && probe.kind === 'world'
    if (!isRootWorldTemplate) {
      input.diagnostics.push({
        severity: 'info',
        code: 'pack_skipped',
        message: probe.note,
        path: at.path
      })
    }
    return !isRootWorldTemplate
  }
  if (probe.state === 'invalid' && (at.depth <= 1 || isContainerParent(at.path))) {
    input.diagnostics.push({
      severity: 'warning',
      code: 'manifest_unreadable',
      message: probe.note,
      path: at.path
    })
  }
  return false
}

/** 受控深度递归扫描全部有效包；命中合法基岩版包根后停止进入其内部子目录。 */
export async function scanAllPacks(input: ScanInput): Promise<BedrockPack[]> {
  const packs: BedrockPack[] = []
  let visited = 0

  const visit = async (
    path: string,
    entries: readonly DirEntry[],
    depth: number
  ): Promise<void> => {
    if (visited >= MAX_VISITED_DIRS) return
    visited += 1
    if (
      hasEntry(entries, 'manifest.json', 'file') &&
      (await handleManifestAt(input, packs, { path, entries, depth }))
    ) {
      return
    }
    if (depth >= MAX_PACK_DEPTH) return
    const subdirs = dirNames(entries, STRUCTURE_IGNORED_DIRS)
      .filter((name) => !isIgnoredStructureDir(name))
      .slice(0, MAX_SUBDIRS)
    for (const name of subdirs) {
      if (visited >= MAX_VISITED_DIRS) return
      const childPath = joinRel(path, name)
      const childEntries = await input.fs.list(absPath(input.dir, childPath))
      if (childEntries) await visit(childPath, childEntries, depth + 1)
    }
  }

  await visit('.', input.entries, 0)
  return packs
}

async function isSinglePackRoot(
  dir: string,
  entries: readonly DirEntry[],
  fs: FileSystemPort
): Promise<boolean> {
  if (!hasEntry(entries, 'manifest.json', 'file')) return false
  const text = await fs.readText(join(dir, 'manifest.json'))
  const classified = text === null ? null : classifyManifest(text)
  if (classified?.kind !== 'bedrock') return false
  const kind = packKind(classified.manifest)
  return kind === 'behavior' || kind === 'resource'
}

/** 压缩包内容根解析：剥离纯外层包装壳或唯一顶层标准世界目录，但保留单包文件夹名不铺平。 */
export async function resolveContentRoot(dir: string, fs: FileSystemPort): Promise<string> {
  let current = dir
  for (let step = 0; step < MAX_SHELL_DEPTH; step++) {
    const entries = await fs.list(current)
    const meaningful = entries?.filter((e) => !ARCHIVE_NOISE.has(e.name.toLowerCase()))
    const only = meaningful?.length === 1 && meaningful[0]?.kind === 'dir' ? meaningful[0] : null
    if (!only) break
    const nextDir = join(current, only.name)
    const inner = await fs.list(nextDir)
    if (!inner) break
    if (isStandardWorldEntries(inner)) return nextDir
    if (await isSinglePackRoot(nextDir, inner, fs)) break
    current = nextDir
  }
  return current
}
