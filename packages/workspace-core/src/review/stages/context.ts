/** 各阶段共用的输入：条目索引、上传结构与各包的 manifest（只读一次）。 */
import type { PackKind, ProjectType } from '@workbench/shared'
import { packKind, readManifest, type Manifest } from '../../manifest/manifest'
import {
  baseName,
  indexTree,
  layoutOf,
  platformKindOf,
  typeFoldersOf,
  type PackageLayout,
  type TreeIndex,
  type TypeFolders
} from '../layout'
import type { PackageTree } from '../tree'

export interface PackInfo {
  /** 包目录（包内路径）。 */
  readonly path: string
  readonly name: string
  readonly folders: TypeFolders
  /** 平台按类型文件夹识别出的类型（platformKindOf）；识别计数与 packs 阶段的规则都用它。 */
  readonly platform: PackKind | null
  /** manifest.json 的包内路径与原始字节；没有时为 null。 */
  readonly manifestPath: string | null
  readonly manifestBytes: Uint8Array | null
  readonly manifest: Manifest | null
  /** manifest 的模块类型给出的类型。 */
  readonly declared: PackKind | null
}

export interface StageContext {
  readonly index: TreeIndex
  readonly type: ProjectType
  readonly layout: PackageLayout
  readonly packs: readonly PackInfo[]
}

/** 文本文件的读取上限；更大的 JSON 与 manifest 不检查。 */
export const MAX_TEXT = 8 * 1024 * 1024

/** 严格按 UTF-8 解码（开头的 BOM 去掉）；不是合法的 UTF-8 时为 null。 */
export function decodeUtf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    // 非法字节序列即“不是 UTF-8”，由调用方报告
    return null
  }
}

const asKind = (kind: string): PackKind | null =>
  kind === 'behavior' || kind === 'resource' ? kind : null

async function packInfo(index: TreeIndex, path: string): Promise<PackInfo> {
  const manifestPath = `${path}/manifest.json`
  const has = index.entry(manifestPath)?.dir === false
  const bytes = has ? await index.tree.read(manifestPath, MAX_TEXT) : null
  const text = bytes ? decodeUtf8(bytes) : null
  const manifest = text === null ? null : readManifest(text)
  const folders = typeFoldersOf(index, path)
  return {
    path,
    name: baseName(path),
    folders,
    platform: platformKindOf(folders),
    manifestPath: has ? manifestPath : null,
    manifestBytes: bytes,
    manifest,
    declared: manifest ? asKind(packKind(manifest)) : null
  }
}

export async function stageContext(tree: PackageTree, type: ProjectType): Promise<StageContext> {
  const index = indexTree(tree)
  const layout = layoutOf(index, type)
  const packs = await Promise.all(layout.packs.map((path) => packInfo(index, path)))
  return { index, type, layout, packs }
}

/** 文件名的扩展名（小写，不带点）。 */
export const extOf = (path: string): string => {
  const name = baseName(path)
  const at = name.lastIndexOf('.')
  return at <= 0 ? '' : name.slice(at + 1).toLowerCase()
}
