/**
 * 把项目打成 zip，结构按类型档案的 upload（项目模型 §7.4）；空目录保留。
 * 给出 UUID 改写表时只改打包出的副本，不动源文件。
 */
import { readFile, rename, rm } from 'node:fs/promises'
import { basename, join } from 'node:path'
import {
  fail,
  isWorldType,
  ok,
  PROJECT_KINDS,
  type ProjectType,
  type Result
} from '@workbench/shared'
import type { WorkbenchPack } from '../config/workbench.types'
import { replaceUuids } from '../manifest/replace-uuids'
import { collectTree, type CollectedEntry } from './collect'
import { writeZip, ZipAborted, type ZipEntry } from './zip-writer'

export interface PackageInput {
  readonly dir: string
  readonly type: ProjectType
  readonly packs: readonly WorkbenchPack[]
  /** 原 UUID → 新 UUID；为空时不改写。 */
  readonly uuids: Readonly<Record<string, string>>
  readonly target: string
  /** 世界类项目的世界目录（相对项目根，`.` 为项目根）；没有世界时为 null。 */
  readonly world?: string | null
  /** upload 为上传平台的压缩包（按类型档案的结构），file 为本地导出的 .mcaddon / .mcworld（不加外层文件夹）。 */
  readonly layout?: 'upload' | 'file'
  /** 中止时在条目之间停下，失败码为 package_cancelled。 */
  readonly signal?: AbortSignal
}

export interface PackageResult {
  readonly bytes: number
  readonly files: number
}

/** 整个项目打包的上限：条目数（含目录）与内容的总字节数；解开上传包时用同样的额度。 */
export const PACKAGE_LIMITS = { maxEntries: 60_000, maxBytes: 2 * 1024 ** 3 } as const

/** 已收集的条目之外还剩的额度（上限按整个项目计算，不是每个包各算一份）。 */
const remaining = (
  collected: readonly CollectedEntry[]
): { maxEntries: number; maxBytes: number } => ({
  maxEntries: PACKAGE_LIMITS.maxEntries - collected.length,
  maxBytes: PACKAGE_LIMITS.maxBytes - collected.reduce((sum, e) => sum + e.size, 0)
})
/** 包含 UUID 的文件：包的 manifest 与世界启用的包列表。 */
const UUID_FILES = new Set([
  'manifest.json',
  'world_behavior_packs.json',
  'world_resource_packs.json'
])

/** 世界启用的包列表：世界类项目的每一项都要带 "type": "Addon"。 */
const PACK_LISTS = new Set(['world_behavior_packs.json', 'world_resource_packs.json'])

/** 材质包上传时的外层文件夹（文档要求把材质文件夹再嵌套一层）。 */
export const UPLOAD_WRAPPER = 'pack'

/** 上传压缩包里放世界的唯一顶层目录；用固定的 ASCII 名称，避免中文路径被平台拒绝。 */
export const UPLOAD_WORLD_ROOT = 'world'

// 世界在项目根时，项目自己的说明、文档与导出产物不属于世界
const NOT_WORLD_DIRS = new Set(['builds', 'docs'])
const NOT_WORLD_FILE =
  /^(readme|license|licence|changelog)(\..+)?$|\.(md|zip|mcworld|mcaddon|mcpack|mctemplate)$/i
const notWorld = (name: string): boolean =>
  NOT_WORLD_DIRS.has(name.toLowerCase()) || NOT_WORLD_FILE.test(name)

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

const dirEntry = (path: string, source: string): CollectedEntry => ({
  path,
  source,
  modified: new Date(),
  size: 0
})

/** 包在根部（prefix 为空）或外层文件夹里；包就在项目根时用固定的文件夹名，项目根的其他文件不放入。 */
async function collectPacks(input: PackageInput, prefix: string): Promise<CollectedEntry[]> {
  const out = prefix ? [dirEntry(prefix, input.dir)] : []
  for (const pack of input.packs) {
    const atRoot = pack.path === '.'
    const rel = atRoot ? `${pack.kind}_pack` : pack.path
    const parts = rel.split('/')
    for (let i = 1; i <= parts.length; i++) {
      out.push(dirEntry(`${prefix}${parts.slice(0, i).join('/')}/`, input.dir))
    }
    const skipTop = atRoot ? (name: string) => notWorld(name) || PACK_LISTS.has(name) : undefined
    const source = join(input.dir, ...pack.path.split('/'))
    out.push(...(await collectTree(source, `${prefix}${rel}/`, { ...remaining(out), skipTop })))
  }
  return out
}

async function collectWorld(input: PackageInput, world: string): Promise<CollectedEntry[]> {
  const root = join(input.dir, ...world.split('/'))
  const prefix = input.layout === 'file' ? '' : `${UPLOAD_WORLD_ROOT}/`
  const entries = await collectTree(root, prefix, { ...remaining([]), skipTop: notWorld })
  if (!prefix) return entries
  return [dirEntry(prefix, root), ...entries]
}

async function collect(input: PackageInput): Promise<CollectedEntry[]> {
  const upload = PROJECT_KINDS[input.type].upload
  if (upload === 'world') return collectWorld(input, input.world ?? '.')
  const wrapped = upload === 'wrapped' && input.layout !== 'file'
  return collectPacks(input, wrapped ? `${UPLOAD_WRAPPER}/` : '')
}

/** 需要改写的文件读出文本后改写：UUID 改写表，世界的包列表。 */
async function rewritten(entry: CollectedEntry, input: PackageInput): Promise<Buffer | null> {
  const name = basename(entry.path).toLowerCase()
  const uuids = Object.keys(input.uuids).length > 0 && UUID_FILES.has(name)
  const addons = isWorldType(input.type) && PACK_LISTS.has(name)
  if (!uuids && !addons) return null
  let text = await readFile(entry.source, 'utf8')
  if (uuids) text = replaceUuids(text, input.uuids)
  if (addons) text = markAddons(text)
  return Buffer.from(text, 'utf8')
}

async function toZipEntries(
  entries: readonly CollectedEntry[],
  input: PackageInput
): Promise<ZipEntry[]> {
  const seen = new Set<string>()
  const out: ZipEntry[] = []
  for (const entry of entries) {
    if (seen.has(entry.path)) continue
    seen.add(entry.path)
    const base = { name: entry.path, modified: entry.modified }
    if (entry.path.endsWith('/')) {
      out.push(base)
      continue
    }
    const data = await rewritten(entry, input)
    out.push(data ? { ...base, data } : { ...base, source: entry.source })
  }
  return out
}

/** 先写到同目录的临时文件，完成后改名；失败时不留下半个文件。 */
export async function buildPackage(input: PackageInput): Promise<Result<PackageResult>> {
  if (isWorldType(input.type) && !input.world) {
    return fail('invalid', '项目里没有世界（level.dat 与 db/），不能打包', { code: 'no_world' })
  }
  if (!isWorldType(input.type) && input.packs.length === 0) {
    return fail('invalid', '项目里没有可以打包的行为包或资源包', { code: 'no_packs' })
  }
  const partial = `${input.target}.part`
  try {
    const entries = await toZipEntries(await collect(input), input)
    // 外层与上级目录的条目也算在内，压缩包解开时用同样的上限
    if (entries.length > PACKAGE_LIMITS.maxEntries) throw new RangeError('文件数超过上限')
    const bytes = await writeZip(partial, entries, input.signal)
    await rename(partial, input.target)
    return ok({ bytes, files: entries.filter((e) => !e.name.endsWith('/')).length })
  } catch (error) {
    await rm(partial, { force: true })
    if (error instanceof ZipAborted)
      return fail('invalid', '已取消打包', { code: 'package_cancelled' })
    if (error instanceof RangeError) {
      return fail('invalid', error.message, { code: 'package_too_large' })
    }
    const code = (error as NodeJS.ErrnoException).code ?? 'io'
    return fail('internal', `打包失败（${code}）`, { code: 'package_failed' })
  }
}
