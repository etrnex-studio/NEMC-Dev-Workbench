/**
 * 把项目打成 zip，直接复用 planProjectUpload 的上传布局投影（空目录保留）。
 * 给出 UUID 改写表时只改打包出的副本，不动源文件。
 */
import { readFile, rename, rm } from 'node:fs/promises'
import { basename } from 'node:path'
import { fail, isOk, isWorldType, ok, type ProjectType, type Result } from '@workbench/shared'
import type { WorkbenchPack } from '../config/workbench.types'
import { replaceUuids } from '../manifest/replace-uuids'
import {
  markAddons,
  PACK_LIST_NAMES,
  PACKAGE_LIMITS,
  planProjectUpload,
  UPLOAD_WORLD_ROOT,
  UPLOAD_WRAPPER,
  type UploadEntry
} from './upload-plan'
import { writeZip, ZipAborted, type ZipEntry } from './zip-writer'

export { markAddons, PACKAGE_LIMITS, UPLOAD_WORLD_ROOT, UPLOAD_WRAPPER }

export interface PackageInput {
  readonly dir: string
  readonly type: ProjectType
  readonly packs: readonly WorkbenchPack[]
  /** 原 UUID → 新 UUID；为空时不改写。 */
  readonly uuids: Readonly<Record<string, string>>
  readonly target: string
  /** 世界类项目是否已存在标准世界（根目录 level.dat 与 db/）。 */
  readonly hasWorld?: boolean
  /** upload 为上传平台的压缩包（按类型档案的结构），file 为本地导出的 .mcaddon / .mcworld（不加外层文件夹）。 */
  readonly layout?: 'upload' | 'file'
  /** 中止时在条目之间停下，失败码为 package_cancelled。 */
  readonly signal?: AbortSignal
}

export interface PackageResult {
  readonly bytes: number
  readonly files: number
}

/** 包含 UUID 的文件：包的 manifest 与世界启用的包列表。 */
const UUID_FILES = new Set([
  'manifest.json',
  'world_behavior_packs.json',
  'world_resource_packs.json'
])

/** 需要改写的文件读出文本后改写：UUID 改写表，世界的包列表。 */
async function rewritten(entry: UploadEntry, input: PackageInput): Promise<Buffer | null> {
  const name = basename(entry.uploadPath).toLowerCase()
  const uuids = Object.keys(input.uuids).length > 0 && UUID_FILES.has(name)
  const addons = isWorldType(input.type) && PACK_LIST_NAMES.has(name)
  if (!uuids && !addons) return null
  let text = await readFile(entry.source, 'utf8')
  if (uuids) text = replaceUuids(text, input.uuids)
  if (addons) text = markAddons(text)
  return Buffer.from(text, 'utf8')
}

async function toZipEntries(
  entries: readonly UploadEntry[],
  input: PackageInput
): Promise<ZipEntry[]> {
  const out: ZipEntry[] = []
  for (const entry of entries) {
    const base = { name: entry.uploadPath, modified: entry.modified }
    if (entry.dir) {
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
  const planned = await planProjectUpload(input)
  if (!isOk(planned)) return planned
  const partial = `${input.target}.part`
  try {
    const entries = await toZipEntries(planned.value.entries, input)
    const bytes = await writeZip(partial, entries, input.signal)
    await rename(partial, input.target)
    return ok({ bytes, files: planned.value.files })
  } catch (error) {
    await rm(partial, { force: true })
    if (error instanceof ZipAborted) {
      return fail('invalid', '已取消打包', { code: 'package_cancelled' })
    }
    const code = (error as NodeJS.ErrnoException).code ?? 'io'
    return fail('internal', `打包失败（${code}）`, { code: 'package_failed' })
  }
}
