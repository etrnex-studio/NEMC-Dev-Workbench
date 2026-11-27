/** 包的位置：世界类项目的包在世界目录的 behavior_packs/、resource_packs/ 容器里，其他类型在项目根（纯函数）。 */
import { isWorldType, type PackKind } from '@workbench/shared'
import type { ProjectDetail, ProjectPackView } from '../../../../../../../shared/dto/projects'

/** 包文件夹名：与主进程的校验一致，只用小写字母、数字与下划线。 */
const PACK_FOLDER = /^[a-z0-9_]{1,40}$/
export const FOLDER_MAX = 40

const CONTAINERS: Readonly<Record<PackKind, string>> = {
  behavior: 'behavior_packs',
  resource: 'resource_packs'
}

export interface PackLayout {
  /** 世界类项目：包放进容器。 */
  readonly world: boolean
  /** 容器所在的目录（相对项目根，带末尾的 /）；项目根为空字符串。 */
  readonly base: string
}

export interface PackMove {
  readonly from: string
  readonly to: string
}

/** 还没有世界的世界类项目按项目根计算（创建世界时世界放在项目根）。 */
export function layoutOf(project: Pick<ProjectDetail, 'type' | 'world'>): PackLayout {
  const path = project.world?.path ?? '.'
  return { world: isWorldType(project.type), base: path === '.' ? '' : `${path}/` }
}

export const folderValid = (folder: string): boolean => PACK_FOLDER.test(folder)

/** 容器的显示路径，例如 behavior_packs/。 */
export const containerOf = (layout: PackLayout, kind: PackKind): string =>
  `${layout.base}${CONTAINERS[kind]}/`

/** 新包的位置（相对项目根）。 */
export const packTarget = (layout: PackLayout, kind: PackKind, folder: string): string =>
  layout.world ? `${containerOf(layout, kind)}${folder}` : folder

/** 名称只含 ASCII 时由名称生成：小写，其余连续字符换成下划线；含其他文字时为空。 */
function slugOf(name: string): string {
  if (!/^[ -~]*$/.test(name)) return ''
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, FOLDER_MAX)
}

/** 默认的文件夹名：由名称生成，否则为 <种类>_pack_<n>；已被占用时顺延编号。 */
export function defaultFolder(
  name: string,
  kind: PackKind,
  taken: (folder: string) => boolean
): string {
  const slug = slugOf(name)
  if (slug && !taken(slug)) return slug
  const stem = slug ? slug.slice(0, FOLDER_MAX - 4) : `${kind}_pack`
  let n = slug ? 2 : 1
  while (taken(`${stem}_${n}`) && n < 999) n++
  return `${stem}_${n}`
}

/** 创建世界时要移进容器的包：不在 behavior_packs/、resource_packs/ 里的（与主进程的规则一致）。 */
export function packMoves(packs: readonly Pick<ProjectPackView, 'path' | 'kind'>[]): PackMove[] {
  return packs.flatMap((p) => {
    const inside = Object.values(CONTAINERS).some((c) => p.path.startsWith(`${c}/`))
    if (p.path === '.' || inside) return []
    return [{ from: p.path, to: `${CONTAINERS[p.kind]}/${p.path.split('/').pop() ?? p.path}` }]
  })
}
