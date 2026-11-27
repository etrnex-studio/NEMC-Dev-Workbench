/** 按类型档案的上传结构找出包与世界（平台按文件夹名识别类型），以及包内路径到项目路径的映射（与打包相反）。 */
import { PROJECT_KINDS, type PackKind, type ProjectType } from '@workbench/shared'
import { UPLOAD_WORLD_ROOT, UPLOAD_WRAPPER } from '../packaging/package'
import type { ReviewFinding } from './finding'
import type { PackageEntry, PackageTree } from './tree'

export const baseName = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

export const parentOf = (path: string): string => {
  const at = path.lastIndexOf('/')
  return at < 0 ? '' : path.slice(0, at)
}

export const joinPath = (dir: string, name: string): string => (dir ? `${dir}/${name}` : name)

export interface TreeIndex {
  readonly tree: PackageTree
  entry(path: string): PackageEntry | undefined
  /** 直接子项；'' 为包的根目录。 */
  children(dir: string): readonly PackageEntry[]
  /** dir 下（含各级子目录）的全部文件。 */
  filesUnder(dir: string): readonly PackageEntry[]
}

export function indexTree(tree: PackageTree): TreeIndex {
  const byPath = new Map(tree.entries.map((e) => [e.path, e]))
  const children = new Map<string, PackageEntry[]>()
  for (const entry of tree.entries) {
    const parent = parentOf(entry.path)
    const list = children.get(parent) ?? []
    list.push(entry)
    children.set(parent, list)
  }
  const files = tree.entries.filter((e) => !e.dir)
  return {
    tree,
    entry: (path) => byPath.get(path),
    children: (dir) => children.get(dir) ?? [],
    filesUnder: (dir) => (dir ? files.filter((f) => f.path.startsWith(`${dir}/`)) : files)
  }
}

export interface PackageLayout {
  /** 放包的位置：附加包为 zip 根目录（''），材质包为外层文件夹；世界类为 null。 */
  readonly packRoot: string | null
  /** 世界目录；不是世界类或找不到时为 null。 */
  readonly world: string | null
  /** 候选的包目录：放包位置的文件夹，世界的 behavior_packs/、resource_packs/ 下的文件夹。 */
  readonly packs: readonly string[]
}

const dirsIn = (index: TreeIndex, dir: string): string[] =>
  index
    .children(dir)
    .filter((e) => e.dir)
    .map((e) => e.path)

/** 唯一的顶层文件夹；有多个时取打包用的 world/，再取第一个有 level.dat 的。 */
function worldDirOf(index: TreeIndex): string | null {
  const top = dirsIn(index, '')
  if (top.length === 1) return top[0] ?? null
  if (top.includes(UPLOAD_WORLD_ROOT)) return UPLOAD_WORLD_ROOT
  return top.find((dir) => index.entry(`${dir}/level.dat`)) ?? null
}

export function layoutOf(index: TreeIndex, type: ProjectType): PackageLayout {
  const upload = PROJECT_KINDS[type].upload
  if (upload === 'world') {
    const world = worldDirOf(index)
    const packs = world
      ? [...dirsIn(index, `${world}/behavior_packs`), ...dirsIn(index, `${world}/resource_packs`)]
      : []
    return { packRoot: null, world, packs }
  }
  const packRoot = upload === 'wrapped' && index.entry(UPLOAD_WRAPPER)?.dir ? UPLOAD_WRAPPER : ''
  return { packRoot, world: null, packs: dirsIn(index, packRoot) }
}

/**
 * 平台的识别方式，识别计数与类型文件夹的规则共用：有 entities/ 的是行为包（资源包里有它也算行为包），
 * 否则有 textures/ 或 shader/ 的是资源包，都没有的不被识别。
 */
export function platformKindOf(folders: TypeFolders): PackKind | null {
  if (folders.entities) return 'behavior'
  return folders.textures || folders.shader ? 'resource' : null
}

/** 包目录里平台用来识别类型的文件夹。 */
export interface TypeFolders {
  readonly entities: boolean
  readonly textures: boolean
  readonly shader: boolean
}

export function typeFoldersOf(index: TreeIndex, pack: string): TypeFolders {
  const has = (name: string): boolean => index.entry(`${pack}/${name}`)?.dir === true
  return { entities: has('entities'), textures: has('textures'), shader: has('shader') }
}

/** 打包时的项目内容：类型、各包的相对路径与世界目录。 */
export interface ProjectContent {
  readonly type: ProjectType
  readonly packs: readonly { readonly path: string; readonly kind: PackKind }[]
  readonly world: string | null
}

const under = (path: string, prefix: string): string | null =>
  path === prefix ? '' : path.startsWith(`${prefix}/`) ? path.slice(prefix.length + 1) : null

const withDir = (dir: string, rest: string): string =>
  dir === '.' || !dir ? rest : rest ? `${dir}/${rest}` : dir

/** 包内路径 → 项目内相对路径；不是打包放入的位置时为 null。 */
export function projectPathOf(content: ProjectContent, path: string): string | null {
  const upload = PROJECT_KINDS[content.type].upload
  if (upload === 'world') {
    const rest = under(path, UPLOAD_WORLD_ROOT)
    return rest === null || content.world === null ? null : withDir(content.world, rest) || null
  }
  const inner = upload === 'wrapped' ? under(path, UPLOAD_WRAPPER) : path
  if (inner === null) return null
  const packs = content.packs
    .map((p) => ({ dir: p.path, zip: p.path === '.' ? `${p.kind}_pack` : p.path }))
    .sort((a, b) => b.zip.length - a.zip.length)
  for (const pack of packs) {
    const rest = under(inner, pack.zip)
    if (rest !== null) return withDir(pack.dir, rest) || null
  }
  return null
}

export const mapFindings = (
  findings: readonly ReviewFinding[],
  content: ProjectContent
): ReviewFinding[] =>
  findings.map((f) => (f.file ? { ...f, projectFile: projectPathOf(content, f.file) } : f))
