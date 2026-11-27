/** archive 与 packs 阶段：文件名与 .mcp（错误码 16、36）；按类型文件夹识别包（10、20、24）。 */
import { finding, type ReviewFinding } from '../finding'
import { baseName } from '../layout'
import { extOf, type PackInfo, type StageContext } from './context'

/** 可打印 ASCII 以外的字符（中文、全角符号等）。 */
const NON_ASCII = /[^ -~]/

export function archiveStage(ctx: StageContext): ReviewFinding[] {
  const out: ReviewFinding[] = []
  for (const entry of ctx.index.tree.entries) {
    const name = baseName(entry.path)
    if (NON_ASCII.test(name))
      out.push(finding('name-non-ascii', { file: entry.path, params: { name } }))
    if (!entry.dir && extOf(entry.path) === 'mcp')
      out.push(finding('mcp-file', { file: entry.path }))
  }
  return out
}

/**
 * manifest 声明的类型没有被平台认出（与识别计数同一个判断 pack.platform）：缺少类型文件夹，
 * 或资源包里有 entities/ 而被认成行为包。报了某个类型的包都不计入这个类型。
 */
function typeFolder(pack: PackInfo): ReviewFinding[] {
  const out: ReviewFinding[] = []
  const at = { file: pack.manifestPath ?? pack.path }
  const missing = (kind: string, folder: string) =>
    finding('type-folder-missing', { ...at, params: { pack: pack.name, kind, folder } })
  if (pack.declared === 'behavior' && pack.platform !== 'behavior') {
    out.push(missing('behavior', 'entities'))
  }
  if (pack.declared === 'resource' && pack.platform !== 'resource') {
    if (!pack.folders.textures && !pack.folders.shader) out.push(missing('resource', 'textures'))
    if (pack.platform === 'behavior') {
      out.push(finding('resource-has-entities', { ...at, params: { pack: pack.name } }))
    }
  }
  return out
}

function packFindings(ctx: StageContext, pack: PackInfo): ReviewFinding[] {
  if (!pack.manifestPath && !pack.platform) {
    return [finding('unrecognized-folder', { file: pack.path, params: { folder: pack.name } })]
  }
  const out = typeFolder(pack)
  if (pack.manifestPath && ctx.index.entry(`${pack.path}/resource_pack`)?.dir) {
    out.push(
      finding('resource-pack-folder', { file: pack.manifestPath, params: { pack: pack.name } })
    )
  }
  return out
}

/** 放包的位置只应有包文件夹（附加包为 zip 根目录，材质包为外层文件夹）。 */
function extraFiles(ctx: StageContext): ReviewFinding[] {
  const root = ctx.layout.packRoot
  if (root === null) return []
  return ctx.index
    .children(root)
    .filter((e) => !e.dir)
    .map((e) => finding('root-extra-files', { file: e.path, params: { name: baseName(e.path) } }))
}

export function packsStage(ctx: StageContext): ReviewFinding[] {
  return [...ctx.packs.flatMap((pack) => packFindings(ctx, pack)), ...extraFiles(ctx)]
}
