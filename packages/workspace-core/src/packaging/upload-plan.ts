/**
 * 统一上传布局投影：把标准项目结构映射为平台上传包或本地导出包的文件集合与双向路径映射。
 * 打包导出（buildPackage）与模拟审查（review）共用同一份投影，确保两者 100% 同源。
 */
import { copyFile, mkdir, open, readFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import {
  fail,
  isOk,
  isWorldType,
  ok,
  PROJECT_KINDS,
  type ProjectType,
  type Result
} from '@workbench/shared'
import type { WorkbenchPack } from '../config/workbench.types'
import { isNotWorldTopEntry } from '../project/exclude'
import { byPath, type PackageEntry, type PackageTree } from '../review/tree'
import { collectTree, type CollectedEntry } from './collect'

/** 整个项目打包的上限：条目数（含目录）与内容的总字节数；解开上传包与审查共用同样的额度。 */
export const PACKAGE_LIMITS = { maxEntries: 60_000, maxBytes: 2 * 1024 ** 3 } as const

/** 材质包上传时的外层文件夹（文档要求把材质文件夹再嵌套一层）。 */
export const UPLOAD_WRAPPER = 'pack'

/** 上传压缩包里放世界的唯一顶层目录；用固定的 ASCII 名称，避免中文路径被平台拒绝。 */
export const UPLOAD_WORLD_ROOT = 'world'

/** 世界启用的包列表：世界类项目的每一项都要带 "type": "Addon"。 */
export const PACK_LIST_NAMES = new Set(['world_behavior_packs.json', 'world_resource_packs.json'])

export interface UploadPlanInput {
  readonly dir: string
  readonly type: ProjectType
  readonly packs: readonly WorkbenchPack[]
  /** 世界类项目是否已存在标准世界（根目录同时有 level.dat 与 db/）。 */
  readonly hasWorld?: boolean
  /** upload 为上传平台结构（世界套 world/、材质包套 pack/）；file 为本地 .mcaddon / .mcworld。 */
  readonly layout?: 'upload' | 'file'
  readonly signal?: AbortSignal
}

export interface UploadEntry {
  /** 上传/导出包内相对路径（正斜杠分隔；目录以 `/` 结尾）。 */
  readonly uploadPath: string
  /** 对应项目内相对路径（纯外层包装目录如 `world/`、`pack/` 为 null；目录不带结尾 `/`）。 */
  readonly projectPath: string | null
  readonly source: string
  readonly dir: boolean
  readonly modified: Date
  readonly size: number
}

export interface ProjectUploadPlan {
  readonly type: ProjectType
  readonly layout: 'upload' | 'file'
  readonly entries: readonly UploadEntry[]
  readonly files: number
  readonly bytes: number
  /** 上传包内路径（不带结尾 `/`）→ 项目内相对路径 的精确查找。 */
  projectPathOf(uploadPath: string): string | null
  /** 转为模拟审查所需的只读虚拟文件树（自动含世界包列表的 Addon 兜底补丁）。 */
  toPackageTree(): PackageTree
  /** 仅将指定上传路径（如 Python 脚本）轻量物化到目标目录，供外部检查进程读取。 */
  materializeFiles(dest: string, uploadPaths: readonly string[]): Promise<void>
}

/** 给世界的包列表补上 "type": "Addon"；不是 JSON 数组时原样返回。 */
export function markAddons(text: string): string {
  let list: unknown
  try {
    list = JSON.parse(text)
  } catch {
    return text
  }
  if (!Array.isArray(list)) return text
  let changed = false
  const next = list.map((item: unknown) => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || 'type' in item) return item
    changed = true
    return { ...item, type: 'Addon' }
  })
  return changed ? `${JSON.stringify(next, null, 4)}\n` : text
}

const remaining = (
  collected: readonly UploadEntry[]
): { maxEntries: number; maxBytes: number } => ({
  maxEntries: PACKAGE_LIMITS.maxEntries - collected.length,
  maxBytes: PACKAGE_LIMITS.maxBytes - collected.reduce((sum, e) => sum + e.size, 0)
})

const dirEntry = (uploadPath: string, projectPath: string | null, source: string): UploadEntry => ({
  uploadPath,
  projectPath,
  source,
  dir: true,
  modified: new Date(),
  size: 0
})

const joinProjectPath = (base: string, rel: string): string =>
  base === '.' ? rel : rel ? `${base}/${rel}` : base

function mapCollected(items: readonly CollectedEntry[], projectBase: string): UploadEntry[] {
  return items.map((e) => ({
    uploadPath: e.path,
    projectPath: joinProjectPath(projectBase, e.relPath),
    source: e.source,
    dir: e.path.endsWith('/'),
    modified: e.modified,
    size: e.size
  }))
}

async function collectPacks(input: UploadPlanInput, prefix: string): Promise<UploadEntry[]> {
  const out = prefix ? [dirEntry(prefix, null, input.dir)] : []
  for (const pack of input.packs) {
    const atRoot = pack.path === '.'
    const rel = atRoot ? `${pack.kind}_pack` : pack.path
    const parts = rel.split('/')
    for (let i = 1; i <= parts.length; i++) {
      const sub = parts.slice(0, i).join('/')
      const projPath = atRoot ? null : sub
      out.push(
        dirEntry(
          `${prefix}${sub}/`,
          projPath,
          atRoot ? input.dir : join(input.dir, ...sub.split('/'))
        )
      )
    }
    const skipTop = atRoot
      ? (name: string) => isNotWorldTopEntry(name) || PACK_LIST_NAMES.has(name)
      : undefined
    const source = atRoot ? input.dir : join(input.dir, ...pack.path.split('/'))
    const collected = await collectTree(source, `${prefix}${rel}/`, { ...remaining(out), skipTop })
    out.push(...mapCollected(collected, pack.path))
  }
  return out
}

async function collectWorld(input: UploadPlanInput): Promise<UploadEntry[]> {
  const prefix = input.layout === 'file' ? '' : `${UPLOAD_WORLD_ROOT}/`
  const collected = await collectTree(input.dir, prefix, {
    ...remaining([]),
    skipTop: isNotWorldTopEntry
  })
  const entries = mapCollected(collected, '.')
  return prefix ? [dirEntry(prefix, null, input.dir), ...entries] : entries
}

function dedupeEntries(raw: readonly UploadEntry[]): UploadEntry[] {
  const seen = new Set<string>()
  const out: UploadEntry[] = []
  for (const entry of raw) {
    if (seen.has(entry.uploadPath)) continue
    seen.add(entry.uploadPath)
    out.push(entry)
  }
  return out
}

async function readHead(file: string, maxBytes: number): Promise<Uint8Array | null> {
  const handle = await open(file, 'r').catch(() => null)
  if (!handle) return null
  try {
    const info = await handle.stat()
    if (!info.isFile()) return null
    const length = Math.min(info.size, maxBytes)
    const buf = Buffer.alloc(length)
    const { bytesRead } = await handle.read(buf, 0, length, 0)
    return buf.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
}

const stripSlash = (p: string): string => (p.endsWith('/') ? p.slice(0, -1) : p)

function buildPlanObject(
  type: ProjectType,
  layout: 'upload' | 'file',
  entries: readonly UploadEntry[]
): ProjectUploadPlan {
  const byUpload = new Map<string, UploadEntry>()
  let files = 0
  let bytes = 0
  for (const entry of entries) {
    byUpload.set(stripSlash(entry.uploadPath), entry)
    if (!entry.dir) {
      files += 1
      bytes += entry.size
    }
  }
  const treeEntries: PackageEntry[] = entries
    .map((e) => ({ path: stripSlash(e.uploadPath), dir: e.dir, size: e.size }))
    .sort(byPath)

  const readVirtual = async (path: string, maxBytes: number): Promise<Uint8Array | null> => {
    const entry = byUpload.get(path)
    if (!entry || entry.dir) return null
    if (isWorldType(type) && PACK_LIST_NAMES.has(basename(path).toLowerCase())) {
      const text = await readFile(entry.source, 'utf8').catch(() => null)
      if (text === null) return null
      const patched = Buffer.from(markAddons(text), 'utf8')
      return patched.length > maxBytes ? patched.subarray(0, maxBytes) : patched
    }
    return readHead(entry.source, maxBytes)
  }

  return {
    type,
    layout,
    entries,
    files,
    bytes,
    projectPathOf: (uploadPath) => byUpload.get(stripSlash(uploadPath))?.projectPath ?? null,
    toPackageTree: () => ({ entries: treeEntries, read: readVirtual }),
    async materializeFiles(dest, uploadPaths) {
      for (const path of uploadPaths) {
        const entry = byUpload.get(stripSlash(path))
        if (!entry || entry.dir) continue
        const target = join(dest, ...stripSlash(entry.uploadPath).split('/'))
        await mkdir(dirname(target), { recursive: true })
        await copyFile(entry.source, target)
      }
    }
  }
}

function validatePlanInput(input: UploadPlanInput): Result<true> {
  if (isWorldType(input.type) && !input.hasWorld) {
    return fail('invalid', '项目里没有世界（level.dat 与 db/），不能打包', { code: 'no_world' })
  }
  if (!isWorldType(input.type) && input.packs.length === 0) {
    return fail('invalid', '项目里没有可以打包的行为包或资源包', { code: 'no_packs' })
  }
  if (input.signal?.aborted) {
    return fail('invalid', '已取消打包', { code: 'package_cancelled' })
  }
  return ok(true)
}

function collectPlanEntries(
  input: UploadPlanInput,
  layout: 'upload' | 'file'
): Promise<readonly UploadEntry[]> {
  const upload = PROJECT_KINDS[input.type].upload
  if (upload === 'world') return collectWorld({ ...input, layout })
  const prefix = upload === 'wrapped' && layout !== 'file' ? `${UPLOAD_WRAPPER}/` : ''
  return collectPacks({ ...input, layout }, prefix)
}

/** 按项目类型与布局规划上传/导出文件集合与精确路径映射；不写盘。 */
export async function planProjectUpload(
  input: UploadPlanInput
): Promise<Result<ProjectUploadPlan>> {
  const valid = validatePlanInput(input)
  if (!isOk(valid)) return valid
  const layout = input.layout ?? 'upload'
  try {
    const raw = await collectPlanEntries(input, layout)
    if (input.signal?.aborted) {
      return fail('invalid', '已取消打包', { code: 'package_cancelled' })
    }
    const entries = dedupeEntries(raw)
    if (entries.length > PACKAGE_LIMITS.maxEntries) {
      return fail('invalid', '文件数超过上限', { code: 'package_too_large' })
    }
    return ok(buildPlanObject(input.type, layout, entries))
  } catch (error) {
    if (error instanceof RangeError) {
      return fail('invalid', error.message, { code: 'package_too_large' })
    }
    const code = (error as NodeJS.ErrnoException).code ?? 'io'
    return fail('internal', `收集项目文件失败（${code}）`, { code: 'package_failed' })
  }
}
