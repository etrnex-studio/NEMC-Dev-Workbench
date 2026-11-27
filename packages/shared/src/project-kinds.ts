/**
 * 项目类型档案：各类型的差异集中在这里，打包、信息页、开发测试与平台关联按档案组合模块（ADR-0026）。
 * 只有数据，主进程、渲染进程与 workspace-core 共用。
 */

export type ProjectType = 'addon' | 'map' | 'lobby' | 'texture'
export type PackKind = 'behavior' | 'resource'
export type ExportFormat = 'mcaddon' | 'mcworld' | 'zip'

/** 上传平台的压缩包结构：packs 包文件夹在根部；wrapped 外层文件夹里放包；world 唯一顶层文件夹里放世界。 */
export type UploadLayout = 'packs' | 'wrapped' | 'world'

export interface ProjectKind {
  /** world：以世界为交付物（地图、联机大厅），包放在世界的 behavior_packs/、resource_packs/ 容器里。 */
  readonly family: 'packs' | 'world'
  readonly packKinds: readonly PackKind[]
  readonly upload: UploadLayout
  /** 可以导出的格式；zip 是上传平台用的压缩包。 */
  readonly exportFormats: readonly ExportFormat[]
  /** 平台资源类别（pri_type）。 */
  readonly category: number
}

const BOTH: readonly PackKind[] = ['behavior', 'resource']

export const PROJECT_KINDS: Readonly<Record<ProjectType, ProjectKind>> = {
  addon: {
    family: 'packs',
    packKinds: BOTH,
    upload: 'packs',
    exportFormats: ['mcaddon', 'zip'],
    category: 2
  },
  map: {
    family: 'world',
    packKinds: BOTH,
    upload: 'world',
    exportFormats: ['mcworld', 'zip'],
    category: 1
  },
  lobby: {
    family: 'world',
    packKinds: BOTH,
    upload: 'world',
    exportFormats: ['mcworld', 'zip'],
    category: 6
  },
  texture: {
    family: 'packs',
    packKinds: ['resource'],
    upload: 'wrapped',
    exportFormats: ['mcaddon', 'zip'],
    category: 3
  }
}

export const PROJECT_TYPES: readonly ProjectType[] = ['addon', 'map', 'lobby', 'texture']

export type WorldType = Extract<ProjectType, 'map' | 'lobby'>

export const isWorldType = (type: ProjectType | null): type is WorldType =>
  type !== null && PROJECT_KINDS[type].family === 'world'

/** 同一类之间可以切换（地图 ⇄ 联机大厅，附加包 ⇄ 材质包）。 */
export const sameFamily = (a: ProjectType, b: ProjectType): boolean =>
  PROJECT_KINDS[a].family === PROJECT_KINDS[b].family

export const typesOfFamily = (family: ProjectKind['family']): ProjectType[] =>
  PROJECT_TYPES.filter((type) => PROJECT_KINDS[type].family === family)

/** 平台资源类别对应的项目类型；没有对应的类别为 null。 */
export const typeOfCategory = (category: number): ProjectType | null =>
  PROJECT_TYPES.find((type) => PROJECT_KINDS[type].category === category) ?? null
